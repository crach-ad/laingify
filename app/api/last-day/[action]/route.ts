import { prisma } from "@/lib/db";
import { timingSafeEqual } from "node:crypto";
import { getSession } from "@/lib/session";
import {
  learnerContext,
  staffContext,
  issueWrapSession,
} from "@/lib/last-day/auth";
import {
  readEntry,
  staffConfig,
  privateHeaders,
  reply,
  parsePortfolio,
  parseAnswers,
  validateMedia,
  portfolioErrors,
} from "@/lib/last-day/server";
import {
  newProject,
  questions,
  csvCell,
  type Staff,
} from "@/lib/last-day/model";
import { assembleProjectIfComplete } from "@/lib/completion";
export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };
export async function GET(req: Request, { params }: Context) {
  const { action } = await params;
  const url = new URL(req.url);
  try {
    if (action === "admin" || action === "csv") {
      const classId = url.searchParams.get("classId") ?? "";
      const staff = await staffContext(classId);
      if (!staff)
        return reply({ error: "Please sign in again as program staff." }, 403);
      const entries = await prisma.lastDayEntry.findMany({
        where: { classId },
        select: {
          learnerId: true,
          portfolioSubmittedAt: true,
          surveySubmittedAt: true,
          updatedAt: true,
          ...(staff.director ? { surveyJson: true } : {}),
        },
      });
      const roster = await prisma.rosterEntry.findMany({
        where: { classId },
        include: { learner: { select: { id: true, displayName: true } } },
      });
      const config = await staffConfig(classId);
      const access = await prisma.lastDayAccess.findMany({
        where: { classId },
        select: { learnerId: true, pin: true },
      });
      if (action === "csv") {
        if (!staff.director)
          return reply({ error: "Director access required." }, 403);
        const anon = url.searchParams.get("anonymous") !== "false";
        const qs = questions(config);
        // Anonymous export omits verbatim free text because it may identify a minor.
        const exportQs = anon ? qs.filter((q) => q.type !== "text") : qs;
        const rows = [
          [
            anon ? "Anonymous response" : "Learner",
            "Submitted at",
            ...exportQs.map((q) => q.label),
          ],
          ...entries
            .filter((e) => e.surveySubmittedAt)
            .map((e, i) => {
              const a = JSON.parse(e.surveyJson ?? "{}");
              return [
                anon
                  ? `Response ${i + 1}`
                  : roster.find((r) => r.learnerId === e.learnerId)?.learner
                      .displayName,
                e.surveySubmittedAt!.toISOString(),
                ...exportQs.map((q) => a[q.id] ?? ""),
              ];
            }),
        ];
        return new Response(
          "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"),
          {
            headers: {
              ...privateHeaders,
              "Content-Type": "text/csv;charset=utf-8",
              "Content-Disposition":
                'attachment; filename="ignite-her-outcomes.csv"',
            },
          },
        );
      }
      return reply({
        director: staff.director,
        config,
        roster: roster.map((r) => ({
          id: r.learnerId,
          name: r.learner.displayName,
          accessCode: access.find((a) => a.learnerId === r.learnerId)?.pin,
          entry: entries.find((e) => e.learnerId === r.learnerId) ?? null,
        })),
      });
    }
    if (action === "portfolio") {
      const learnerId = url.searchParams.get("learnerId") ?? "";
      const classId = url.searchParams.get("classId") ?? "";
      const staff = await staffContext(classId);
      const learner = await learnerContext();
      if (
        !staff &&
        !(learner?.learner.id === learnerId && learner.klass.id === classId)
      )
        return reply({ error: "Private portfolio." }, 403);
      if (
        !(await prisma.rosterEntry.findUnique({
          where: { classId_learnerId: { classId, learnerId } },
        }))
      )
        return reply({ error: "Portfolio not found." }, 404);
      const entry = await readEntry(learnerId, classId);
      const person = await prisma.learner.findUnique({
        where: { id: learnerId },
        select: { displayName: true },
      });
      return reply({
        name: person?.displayName,
        portfolio: JSON.parse(
          entry?.portfolioJson ?? '{"projects":[],"changed":"","next":""}',
        ),
      });
    }
    if (action === "media") {
      const asset = await prisma.lastDayAsset.findUnique({
        where: { id: url.searchParams.get("id") ?? "" },
      });
      if (!asset) return reply({ error: "Not found." }, 404);
      const learner = await learnerContext();
      const staff = await staffContext(asset.classId);
      if (
        !staff &&
        !(
          learner?.learner.id === asset.learnerId &&
          learner.klass.id === asset.classId
        )
      )
        return reply({ error: "Private media." }, 403);
      return new Response(new Uint8Array(asset.bytes), {
        headers: {
          ...privateHeaders,
          "Content-Type": asset.mime,
          "Content-Disposition": "inline",
        },
      });
    }
    const learner = await learnerContext();
    if (!learner)
      return reply(
        { error: "Please sign in again to open your private wrap-up." },
        401,
      );
    const {
      learner: { id: learnerId },
      klass: { id: classId },
    } = learner;
    if (action === "previous-media") {
      const evidence = await prisma.evidence.findFirst({ where: { id: url.searchParams.get("id") ?? "", learnerId, type: "PHOTO", moduleId: { in: learner.klass.modules.map(m => m.moduleId) } }, select: { url: true } });
      const match = evidence?.url?.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/);
      if (!match) return reply({ error: "Photo preview unavailable." }, 404);
      return new Response(new Uint8Array(Buffer.from(match[2], "base64")), { headers: { ...privateHeaders, "Content-Type": match[1] } });
    }
    if (action === "previous") {
      const assigned = learner.klass.modules.map((m) => m.moduleId);
      const photos = await prisma.evidence.findMany({
        where: { learnerId, type: "PHOTO", moduleId: { in: assigned } },
        select: { id: true, caption: true, moduleId: true },
        orderBy: { createdAt: "desc" },
      });
      return reply({
        photos: photos.map((p) => ({
          ...p,
          title: learner.klass.modules.find((m) => m.moduleId === p.moduleId)
            ?.module.title,
        })),
      });
    }
    if (action !== "state") return reply({ error: "Not found." }, 404);
    const entry = await readEntry(learnerId, classId);
    return reply({
      learnerId,
      classId,
      name: learner.learner.displayName,
      config: await staffConfig(classId),
      revision: entry?.revision ?? 0,
      portfolio: entry
        ? JSON.parse(entry.portfolioJson)
        : { projects: [newProject()], changed: "", next: "" },
      answers: entry ? JSON.parse(entry.surveyJson) : {},
      portfolioSubmittedAt: entry?.portfolioSubmittedAt,
      surveySubmittedAt: entry?.surveySubmittedAt,
    });
  } catch {
    return reply(
      { error: "We could not load this right now. Please retry." },
      503,
    );
  }
}
export async function POST(req: Request, { params }: Context) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    new URL(origin).host !== (req.headers.get("host") ?? new URL(req.url).host)
  )
    return reply({ error: "Request not allowed." }, 403);
  const { action } = await params;
  try {
    const raw = await req.text();
    if (raw.length > 2_500_000)
      return reply(
        {
          error:
            "This upload is too large. Try a smaller photo or shorter recording.",
        },
        413,
      );
    const body = JSON.parse(raw);
    if (action === "unlock") {
      const session = await getSession();
      if (!session)
        return reply({ error: "Sign in to your classroom first." }, 401);
      const identity = { learnerId: session.learnerId, classId: session.classId };
      const enrollment = await prisma.rosterEntry.findUnique({
        where: { classId_learnerId: identity },
        include: { class: { include: { org: true } } },
      });
      if (
        !enrollment ||
        !["IgniteHer", "IgniteHer Demo"].includes(enrollment.class.org.name)
      )
        return reply({ error: "Classroom access required." }, 403);
      const ok = await prisma.$transaction(async (tx) => {
        // Row lock prevents concurrent attempts from bypassing the attempt counter.
        await tx.$queryRaw`SELECT "learnerId" FROM "LastDayAccess" WHERE "learnerId"=${session.learnerId} AND "classId"=${session.classId} FOR UPDATE`;
        const access = await tx.lastDayAccess.findUnique({
          where: { learnerId_classId: identity },
        });
        if (!access || (access.lockedUntil && access.lockedUntil > new Date()))
          return false;
        const input = Buffer.from(String(body.pin ?? ""));
        const expected = Buffer.from(access.pin);
        const correct =
          input.length === expected.length && timingSafeEqual(input, expected);
        const failed = access.lockedUntil ? 1 : access.failedAttempts + 1;
        await tx.lastDayAccess.update({
          where: { learnerId_classId: identity },
          data: correct
            ? { failedAttempts: 0, lockedUntil: null }
            : {
                failedAttempts: failed,
                lockedUntil:
                  failed >= 5 ? new Date(Date.now() + 15 * 60000) : null,
              },
        });
        return correct;
      });
      if (!ok)
        return reply(
          {
            error:
              "That wrap-up code did not work. Ask your instructor for your code. After five tries, wait 15 minutes.",
          },
          403,
        );
      await issueWrapSession(session.learnerId, "learner", session.classId);
      return reply({ ok: true });
    }
    if (action === "config") {
      const staff = await staffContext(String(body.classId));
      if (!staff?.director)
        return reply({ error: "Director access required." }, 403);
      const config = body.config as Staff[];
      if (
        !Array.isArray(config) ||
        config.length !== 4 ||
        config.some(
          (s, i) =>
            s.id !== ["lead", "room", "technical", "partners"][i] ||
            typeof s.label !== "string" ||
            !s.label.trim() ||
            s.label.length > 100,
        )
      )
        return reply(
          { error: "Provide a name for each of the four team roles." },
          400,
        );
      await prisma.lastDayConfig.upsert({
        where: { classId: staff.klass.id },
        create: { classId: staff.klass.id, staffJson: JSON.stringify(config) },
        update: { staffJson: JSON.stringify(config) },
      });
      return reply({ ok: true });
    }
    const ctx = await learnerContext();
    if (!ctx) return reply({ error: "Please sign in again." }, 401);
    const learnerId = ctx.learner.id,
      classId = ctx.klass.id;
    if (action === "remove-media") {
      const id = String(body.id ?? "");
      const entry = await readEntry(learnerId, classId);
      const portfolio = entry ? JSON.parse(entry.portfolioJson) : { projects: [] };
      if (portfolio.projects?.some((p: { media: { id: string }[] }) => p.media.some(m => m.id === id))) return reply({ error: "Remove this photo from all project cards and save first." }, 409);
      await prisma.lastDayAsset.deleteMany({ where: { id, learnerId, classId } });
      return reply({ ok: true });
    }
    if (action === "upload" || action === "import") {
      let data = String(body.data ?? "");
      if (action === "import") {
        const evidence = await prisma.evidence.findFirst({
          where: {
            id: String(body.evidenceId),
            learnerId,
            type: "PHOTO",
            moduleId: { in: ctx.klass.modules.map((m) => m.moduleId) },
          },
        });
        if (!evidence?.url?.startsWith("data:image/"))
          return reply(
            {
              error:
                "This earlier photo cannot be imported. Please upload a copy.",
            },
            400,
          );
        data = evidence.url;
      }
      const match = data.match(
        /^data:(image\/(?:jpeg|png|webp)|audio\/(?:webm|mp4|ogg|mpeg))(?:;codecs=[^;,]+)?;base64,([A-Za-z0-9+/=\r\n]+)$/,
      );
      if (!match)
        return reply(
          {
            error: "Use a JPG, PNG, WebP photo or a supported voice recording.",
          },
          400,
        );
      const bytes = Buffer.from(match[2], "base64");
      if (!bytes.length || bytes.length > 1_800_000)
        return reply(
          { error: "Try a smaller photo or a shorter voice note." },
          413,
        );
      const asset = await prisma.lastDayAsset.create({
        data: { learnerId, classId, mime: match[1], bytes },
      });
      return reply({
        id: asset.id,
        kind: match[1].startsWith("image/") ? "photo" : "audio",
        caption: "",
      });
    }
    if (!["save", "portfolio-submit", "survey-submit"].includes(action))
      return reply({ error: "Not found." }, 404);
    const portfolio = parsePortfolio(body.portfolio);
    await validateMedia(portfolio, learnerId, classId);
    const answers = parseAnswers(body.answers, await staffConfig(classId));
    if (action === "portfolio-submit" && portfolioErrors(portfolio).length)
      return reply({ error: portfolioErrors(portfolio)[0] }, 400);
    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.lastDayEntry.upsert({
        where: { learnerId_classId: { learnerId, classId } },
        create: { learnerId, classId },
        update: {},
      });
      if (entry.revision !== body.revision) return { conflict: true };
      if (action === "survey-submit" && !entry.portfolioSubmittedAt)
        throw new Error("Finish your portfolio before submitting the survey.");
      // The first survey submit locks the answers; later draft saves cannot overwrite them.
      const updated = await tx.lastDayEntry.updateMany({
        where: { id: entry.id, revision: body.revision },
        data: {
          portfolioJson: JSON.stringify(portfolio),
          ...(entry.surveySubmittedAt
            ? {}
            : { surveyJson: JSON.stringify(answers) }),
          revision: { increment: 1 },
          ...(action === "portfolio-submit"
            ? { portfolioSubmittedAt: new Date() }
            : {}),
          ...(action === "survey-submit" && !entry.surveySubmittedAt
            ? { surveySubmittedAt: new Date() }
            : {}),
        },
      });
      if (!updated.count) return { conflict: true };
      return {
        entry: await tx.lastDayEntry.findUniqueOrThrow({
          where: { id: entry.id },
        }),
      };
    });
    if (!result.entry)
      return reply(
        {
          error:
            "A newer draft was saved in another tab. Reload to compare before saving again.",
          conflict: true,
        },
        409,
      );
    const entry = result.entry;
    if (entry.portfolioSubmittedAt && entry.surveySubmittedAt) {
      for (const c of await prisma.criterion.findMany({
        where: { moduleId: ctx.module.id },
      }))
        await prisma.criterionStatus.upsert({
          where: { learnerId_criterionId: { learnerId, criterionId: c.id } },
          create: {
            learnerId,
            criterionId: c.id,
            status: "MET",
            decidedBy: "system",
          },
          update: { status: "MET", decidedBy: "system" },
        });
      await assembleProjectIfComplete(learnerId, ctx.module.id);
    }
    return reply({
      revision: entry.revision,
      portfolioSubmittedAt: entry.portfolioSubmittedAt,
      surveySubmittedAt: entry.surveySubmittedAt,
    });
  } catch (e) {
    return reply(
      {
        error:
          e instanceof SyntaxError
            ? "This draft could not be read."
            : e instanceof Error && !e.message.includes("prisma")
              ? e.message
              : "Could not save. Your draft is still on this device; please retry.",
      },
      400,
    );
  }
}
