import { getSession, getInstructorSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { MODULE_TITLE } from "./model";
export async function learnerContext() {
  const s = await getSession();
  if (!s?.classId) return null;
  const roster = await prisma.rosterEntry.findUnique({
    where: {
      classId_learnerId: { classId: s.classId, learnerId: s.learnerId },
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
  const s = await getInstructorSession();
  if (!s) return null;
  const instructor = await prisma.instructor.findUnique({
    where: { id: s.instructorId },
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
