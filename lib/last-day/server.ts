import { prisma } from "@/lib/db";
import {
  DEFAULT_STAFF,
  type Portfolio,
  type Staff,
  type Answers,
  portfolioErrors,
  surveyErrors,
} from "./model";
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: privateHeaders });
export async function staffConfig(classId: string): Promise<Staff[]> {
  const row = await prisma.lastDayConfig.findUnique({ where: { classId } });
  return row ? JSON.parse(row.staffJson) : DEFAULT_STAFF;
}
export async function readEntry(learnerId: string, classId: string) {
  return prisma.lastDayEntry.findUnique({
    where: { learnerId_classId: { learnerId, classId } },
  });
}
export function parsePortfolio(value: unknown): Portfolio {
  if (!value || typeof value !== "object")
    throw new Error("Your portfolio could not be read.");
  const p = value as Portfolio;
  if (
    !Array.isArray(p.projects) ||
    typeof p.changed !== "string" ||
    typeof p.next !== "string"
  )
    throw new Error("Check your portfolio fields.");
  const ids = new Set<string>();
  for (const project of p.projects) {
    if (typeof project.id !== "string" || ids.has(project.id))
      throw new Error("Each project needs its own card.");
    ids.add(project.id);
    for (const key of [
      "title",
      "type",
      "otherType",
      "description",
      "built",
      "otherSkills",
      "session",
      "status",
      "proud",
      "challenge",
      "differently",
      "learned",
      "confidence",
    ] as const)
      if (typeof project[key] !== "string" || project[key].length > 10000)
        throw new Error("Keep each project field under 10,000 characters.");
    if (
      !Array.isArray(project.skills) ||
      !project.skills.every((v) => typeof v === "string") ||
      !Array.isArray(project.contacts) ||
      !Array.isArray(project.media)
    )
      throw new Error("Check your project details.");
    if (
      !project.contacts.every((c) =>
        [c.id, c.name, c.role, c.detail, c.note].every(
          (v) => typeof v === "string" && v.length <= 2000,
        ),
      )
    )
      throw new Error("Check the contact details.");
    if (
      !project.media.every(
        (m) =>
          typeof m.id === "string" &&
          typeof m.caption === "string" &&
          m.caption.length <= 2000 &&
          ["photo", "audio"].includes(m.kind),
      )
    )
      throw new Error("Check your media captions.");
  }
  return p;
}
export async function validateMedia(
  p: Portfolio,
  learnerId: string,
  classId: string,
) {
  const ids = [...new Set(p.projects.flatMap((p) => p.media.map((m) => m.id)))];
  if (
    ids.length !==
    (await prisma.lastDayAsset.count({
      where: { id: { in: ids }, learnerId, classId },
    }))
  )
    throw new Error("One of your uploads is missing. Please add it again.");
}
export function parseAnswers(value: unknown, staff: Staff[]): Answers {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Check your survey answers.");
  const a = value as Answers;
  const errors = surveyErrors(a, staff);
  if (errors.length) throw new Error(errors[0]);
  return a;
}
export { portfolioErrors };
