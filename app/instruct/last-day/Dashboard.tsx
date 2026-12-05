"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  questions,
  score,
  type Answers,
  type Staff,
} from "@/lib/last-day/model";
import s from "@/app/last-day/wrap.module.css";
type Row = {
  id: string;
  name: string;
  accessCode?: string;
  entry: null | {
    portfolioSubmittedAt: string | null;
    surveySubmittedAt: string | null;
    surveyJson?: string;
    updatedAt: string;
  };
};
type Data = { director: boolean; config: Staff[]; roster: Row[] };
export default function Dashboard({ classId }: { classId: string }) {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [filter, setFilter] = useState(""),
    [config, setConfig] = useState<Staff[] | null>(null),
    [saved, setSaved] = useState(""),
    [summary, setSummary] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const r = await fetch(
          `/api/last-day/admin?classId=${encodeURIComponent(classId)}`,
          { cache: "no-store" },
        );
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (active) {
          setData(d);
          setError("");
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }
    void refresh();
    const t = setInterval(refresh, 10000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [classId]);
  if (!data)
    return (
      <main className={s.wrap}>
        <h1>Last Day Wrap Up</h1>
        <p role="status">{error || "Loading completion…"}</p>
        <Link href="/instruct/login">Staff sign-in →</Link>
      </main>
    );
  const submitted = data.roster.filter((r) => r.entry?.surveySubmittedAt),
    responses: Answers[] = submitted.map((r) =>
      JSON.parse(r.entry?.surveyJson ?? "{}"),
    ),
    stats = score(responses, data.config),
    qs = questions(data.config);
  const sections = [
    ...new Set(qs.filter((q) => q.type === "text").map((q) => q.section)),
  ];
  return (
    <main className={s.wrap}>
      <div className={`${s.top} ${s.noPrint}`}>
        <Link href={`/instruct/class/${classId}`}>← Classroom</Link>
        <span>Updates every 10 seconds</span>
      </div>
      <header className={s.hero}>
        <p>IGNITE HER · PROGRAM OUTCOMES</p>
        <h1>{summary ? "Cohort outcomes summary" : "Last Day Wrap Up"}</h1>
        <p>
          {data.roster.filter((r) => r.entry?.portfolioSubmittedAt).length} /{" "}
          {data.roster.length} portfolios complete · {submitted.length} /{" "}
          {data.roster.length} surveys submitted
        </p>
        <p>
          Retrospective self-reports · December 5, 2026 · {submitted.length}{" "}
          submitted responses. Skipped answers are excluded from question
          averages. Change scores use matched before/now pairs.
        </p>
      </header>
      {error && (
        <p className={s.notice} role="alert">
          {error}
        </p>
      )}
      <div className={`${s.nav} ${s.noPrint}`}>
        <button onClick={() => setSummary(!summary)}>
          {summary ? "Back to full dashboard" : "Outcomes summary"}
        </button>
        <button onClick={() => window.print()}>Print / save as PDF</button>
        {data.director && (
          <>
            <a
              className={s.link}
              href={`/api/last-day/csv?classId=${classId}&anonymous=true`}
            >
              Anonymous CSV (ratings only)
            </a>
            <a
              className={s.link}
              href={`/api/last-day/csv?classId=${classId}&anonymous=false`}
            >
              Full private CSV
            </a>
          </>
        )}
      </div>
      {!summary && (
        <section className={`${s.card} ${s.noPrint}`}>
          <h2>Who needs a hand?</h2>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Private wrap-up code</th>
                  <th>Portfolio</th>
                  <th>Survey</th>
                  <th>Last saved</th>
                </tr>
              </thead>
              <tbody>
                {data.roster.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        href={`/last-day/portfolio?learnerId=${r.id}&classId=${classId}`}
                      >
                        {r.name}
                      </Link>
                    </td>
                    <td>
                      <details>
                        <summary>Show code</summary>
                        {r.accessCode ?? "Not provisioned"}
                      </details>
                    </td>
                    <td>
                      {r.entry?.portfolioSubmittedAt
                        ? "Complete"
                        : "Not finished"}
                    </td>
                    <td>
                      {r.entry?.surveySubmittedAt
                        ? "Submitted"
                        : r.entry
                          ? "Not submitted"
                          : "Not started"}
                    </td>
                    <td>
                      {r.entry
                        ? new Date(r.entry.updatedAt).toLocaleTimeString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {data.director ? (
        <>
          <section className={s.card}>
            <h2>Recommendation & growth</h2>
            <p>
              Net Promoter Score:{" "}
              <strong>
                {stats.nps === null ? "No responses" : stats.nps.toFixed(1)}
              </strong>{" "}
              · n = {stats.npsCount}
            </p>
            <p className={s.muted}>
              % scoring 9–10 minus % scoring 0–6. Scores of 7–8 are passive.
              Range: −100 to +100.
            </p>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Matched pairs</th>
                  <th>Average change / 5</th>
                </tr>
              </thead>
              <tbody>
                {stats.changes.map((c) => (
                  <tr key={c.skill}>
                    <td>{c.skill}</td>
                    <td>{c.count}</td>
                    <td>
                      {c.change === null
                        ? "—"
                        : `${c.change >= 0 ? "+" : ""}${c.change.toFixed(2)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={s.muted}>
              These ratings describe students’ perceived growth, not an
              independent measurement of learning or causation.
            </p>
          </section>
          <section className={s.card}>
            <h2>Question results</h2>
            <div className={s.scroll}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>Question</th>
                    <th>n</th>
                    <th>Mean</th>
                    <th>Distribution (rating: count)</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.ratings.map((q) => (
                    <tr key={q.id}>
                      <td>
                        {q.label}
                        <br />
                        <small>
                          {q.min}: {q.low} · {q.max}: {q.high}
                        </small>
                      </td>
                      <td>{q.count}</td>
                      <td>{q.average?.toFixed(2) ?? "—"}</td>
                      <td>
                        {q.distribution
                          .map((d) => `${d.value}: ${d.count}`)
                          .join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Choices & permissions</h3>
            {qs
              .filter((q) => q.type === "select" || q.type === "boolean")
              .map((q) => (
                <p key={q.id}>
                  <strong>{q.label}:</strong>{" "}
                  {(q.options ?? ["Yes", "No"])
                    .map((option) => {
                      const value =
                        q.type === "boolean" ? option === "Yes" : option;
                      return `${option}: ${responses.filter((r) => r[q.id] === value).length}`;
                    })
                    .join(" · ")}{" "}
                  · skipped:{" "}
                  {
                    responses.filter(
                      (r) => r[q.id] === undefined || r[q.id] === "",
                    ).length
                  }
                </p>
              ))}
          </section>
          {!summary && (
            <>
              <section className={`${s.card} ${s.noPrint}`}>
                <h2>Student words · director only</h2>
                <p className={s.muted}>
                  Free text may identify a student. Review and remove
                  identifying details before using an opted-in quotation in a
                  report. Director-only comments are never included in the
                  outcomes summary.
                </p>
                <label className={s.field}>
                  Search open-text answers
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                </label>
                {sections.map((section) => (
                  <section key={section}>
                    <h3>{section}</h3>
                    {qs
                      .filter((q) => q.section === section && q.type === "text")
                      .map((q) => (
                        <div key={q.id}>
                          <h3>{q.label}</h3>
                          {submitted
                            .map((row, i) => ({
                              row,
                              answer: responses[i][q.id],
                              response: responses[i],
                            }))
                            .filter(
                              (v) =>
                                typeof v.answer === "string" &&
                                v.answer.trim() &&
                                `${v.answer} ${v.row.name} ${q.label}`
                                  .toLowerCase()
                                  .includes(filter.toLowerCase()),
                            )
                            .map((v) => (
                              <article className={s.notice} key={v.row.id}>
                                <p>{String(v.answer)}</p>
                                <p className={s.muted}>
                                  {v.row.name} ·{" "}
                                  {v.response.quote === true
                                    ? "Anonymous quote permission given"
                                    : "No quote permission"}
                                  {q.id.startsWith("staff_") &&
                                  v.response[
                                    q.id.replace(/_(well|better)$/, "_private")
                                  ] === true
                                    ? " · Only for the director"
                                    : ""}
                                </p>
                              </article>
                            ))}
                        </div>
                      ))}
                  </section>
                ))}
              </section>
              <section className={`${s.card} ${s.noPrint}`}>
                <h2>Names shown in the survey</h2>
                <p className={s.muted}>
                  Edit the names for the four existing roles. Stable role IDs
                  preserve results when a display name changes.
                </p>
                {(config ?? data.config).map((person, i) => (
                  <label className={s.field} key={person.id}>
                    {person.id}
                    <input
                      value={person.label}
                      maxLength={100}
                      onChange={(e) =>
                        setConfig(
                          (config ?? data.config).map((v, j) =>
                            j === i ? { ...v, label: e.target.value } : v,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  onClick={async () => {
                    const r = await fetch("/api/last-day/config", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        classId,
                        config: config ?? data.config,
                      }),
                    });
                    const result = await r.json();
                    setSaved(r.ok ? "Names saved." : result.error);
                  }}
                >
                  Save names
                </button>
                <p role="status">{saved}</p>
              </section>
            </>
          )}
        </>
      ) : (
        <p className={s.notice}>
          Survey answers and results are restricted to the program director. You
          can view completion and open student portfolios.
        </p>
      )}
    </main>
  );
}
