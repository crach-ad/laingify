/* eslint-disable @next/next/no-img-element -- private media is served through an authenticated route */
"use client";
import type { Portfolio } from "@/lib/last-day/model";
import s from "./wrap.module.css";
export default function PortfolioPreview({
  portfolio,
  name,
}: {
  portfolio: Portfolio;
  name: string;
}) {
  return (
    <section className={s.portfolio}>
      <div className={s.top}>
        <div>
          <p className={s.muted}>IGNITE HER · MY PORTFOLIO</p>
          <h2>{name}’s journey</h2>
        </div>
        <button className={s.noPrint} onClick={() => window.print()}>
          Print / save as PDF
        </button>
      </div>
      <p className={`${s.notice} ${s.noPrint}`}>
        Private to you and program staff. Contact details are left out of this
        preview and PDF. Review your words and photos before sharing a
        downloaded copy.
      </p>
      {portfolio.projects.map((p) => (
        <article key={p.id} className={s.card}>
          <h2>{p.title || "Untitled project"}</h2>
          <p className={s.muted}>
            {p.type === "Other" ? p.otherType : p.type} · {p.status}{" "}
            {p.session && `· ${p.session}`}
          </p>
          <p>{p.description}</p>
          <h3>What I built or did</h3>
          <p>{p.built}</p>
          <p>
            <strong>Tools & skills:</strong>{" "}
            {[...p.skills, p.otherSkills].filter(Boolean).join(", ")}
          </p>
          <div className={s.photos}>
            {p.media.map((m) => (
              <figure key={m.id}>
                {m.kind === "photo" ? (
                  <img
                    src={`/api/last-day/media?id=${encodeURIComponent(m.id)}`}
                    alt={m.caption || `Photo of ${p.title}`}
                  />
                ) : (
                  <audio
                    controls
                    src={`/api/last-day/media?id=${encodeURIComponent(m.id)}`}
                  />
                )}
                <figcaption>{m.caption}</figcaption>
              </figure>
            ))}
          </div>
          {[
            ["What I am proud of", p.proud],
            ["How I got through a challenge", p.challenge],
            ["What I would do differently", p.differently],
            ["What I learned", p.learned],
          ].map(
            ([label, value]) =>
              value && (
                <div key={label}>
                  <h3>{label}</h3>
                  <p>{value}</p>
                </div>
              ),
          )}
          {p.confidence && <p>My confidence: {p.confidence} / 5</p>}
        </article>
      ))}
      <article className={s.card}>
        <h2>Looking back, moving forward</h2>
        <h3>How I have changed since September</h3>
        <p>{portfolio.changed}</p>
        <h3>What I will do next</h3>
        <p>{portfolio.next}</p>
      </article>
    </section>
  );
}
