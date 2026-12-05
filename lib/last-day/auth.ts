import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { MODULE_TITLE } from "./model";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const cookieName = (role: string) => `ll_wrap_${role}`;
export async function issueWrapSession(
  subjectId: string,
  role: "learner" | "staff",
  classId?: string,
) {
  const jar = await cookies();
  const old = jar.get(cookieName(role))?.value;
  if (old)
    await prisma.lastDaySession.deleteMany({ where: { tokenHash: hash(old) } });
  const token = randomBytes(32).toString("base64url");
  await prisma.lastDaySession.create({
    data: {
      tokenHash: hash(token),
      subjectId,
      role,
      classId,
      expiresAt: new Date(Date.now() + 7 * 86400000),
    },
  });
  jar.set(cookieName(role), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 86400,
  });
}
export async function clearWrapSession(role: string) {
  const jar = await cookies();
  const raw = jar.get(cookieName(role))?.value;
  if (raw)
    await prisma.lastDaySession
      .deleteMany({ where: { tokenHash: hash(raw) } })
      .catch(() => {});
  jar.delete(cookieName(role));
}
export async function wrapIdentity(role: "learner" | "staff") {
  const raw = (await cookies()).get(cookieName(role))?.value;
  if (!raw) return null;
  const session = await prisma.lastDaySession.findUnique({
    where: { tokenHash: hash(raw) },
  });
  if (!session || session.role !== role || session.expiresAt < new Date())
    return null;
  return session;
}
export async function learnerContext() {
  const s = await wrapIdentity("learner");
  if (!s?.classId) return null;
  const roster = await prisma.rosterEntry.findUnique({
    where: {
      classId_learnerId: { classId: s.classId, learnerId: s.subjectId },
    },
    include: {
      learner: true,
      class: { include: { org: true, modules: { include: { module: true } } } },
    },
  });
  const assignment = roster?.class.modules.find(
    (m) => m.module.title === MODULE_TITLE && m.module.board === "last-day",
  );
  if (
    !roster ||
    !assignment ||
    !["IgniteHer", "IgniteHer Demo"].includes(roster.class.org.name)
  )
    return null;
  return {
    learner: roster.learner,
    klass: roster.class,
    module: assignment.module,
  };
}
export async function staffContext(classId: string) {
  const s = await wrapIdentity("staff");
  if (!s) return null;
  const instructor = await prisma.instructor.findUnique({
    where: { id: s.subjectId },
    include: { accessOrgs: true },
  });
  const klass = await prisma.class.findUnique({
    where: { id: classId },
    include: { org: true },
  });
  if (
    !instructor ||
    !klass ||
    !["IgniteHer", "IgniteHer Demo"].includes(klass.org.name) ||
    ![instructor.orgId, ...instructor.accessOrgs.map((o) => o.id)].includes(
      klass.orgId,
    )
  )
    return null;
  const directors = (
    process.env.LAST_DAY_DIRECTOR_EMAILS ?? "crachad@lainglaing.com"
  )
    .toLowerCase()
    .split(",")
    .map((s) => s.trim());
  return {
    instructor,
    klass,
    director: directors.includes(instructor.email.toLowerCase()),
  };
}
