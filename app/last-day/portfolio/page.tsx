import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { learnerContext, staffContext } from "@/lib/last-day/auth";
import { readEntry } from "@/lib/last-day/server";
import PortfolioPreview from "../PortfolioPreview";
import s from "../wrap.module.css";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string; classId?: string }>;
}) {
  const { learnerId = "", classId = "" } = await searchParams;
  const staff = await staffContext(classId),
    learner = await learnerContext();
  if (
    !staff &&
    !(learner?.learner.id === learnerId && learner.klass.id === classId)
  )
    redirect("/last-day");
  const roster = await prisma.rosterEntry.findUnique({
    where: { classId_learnerId: { classId, learnerId } },
    include: { learner: { select: { displayName: true } } },
  });
  if (!roster) notFound();
  const entry = await readEntry(learnerId, classId);
  if (!entry) notFound();
  const portfolio = JSON.parse(entry.portfolioJson);
  return (
    <main className={s.wrap}>
      <PortfolioPreview
        portfolio={portfolio}
        name={roster.learner.displayName}
      />
      {staff && (
        <section className={s.noPrint}>
          <h2>Private project contacts · staff only</h2>
          {portfolio.projects.map(
            (p: {
              id: string;
              title: string;
              contacts: {
                id: string;
                name: string;
                role: string;
                detail: string;
                note: string;
              }[];
            }) => (
              <details key={p.id}>
                <summary>{p.title}</summary>
                {p.contacts.map((c) => (
                  <p key={c.id}>
                    {c.name} · {c.role} · {c.detail} · {c.note}
                  </p>
                ))}
              </details>
            ),
          )}
        </section>
      )}
    </main>
  );
}
