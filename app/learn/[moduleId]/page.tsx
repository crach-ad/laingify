import {setForTitle} from '@/lib/bebras/challenges';
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { bandConfig } from "@/lib/bands";
import { requireLearner } from "@/lib/learner";
import { evaluateModule } from "@/lib/completion";
import { slugifyTopic, moduleTopic, LETTER_LEAPER_PLAY_PATH } from "@/lib/topics";
import SpriteChat from "../SpriteChat";
import ModuleWorkspace from "./ModuleWorkspace";
import Lesson from "./Lesson";
import Tutorial from "./Tutorial";

type Block = {
  type: string;
  text?: string;
  url?: string;
  capture?: "photo" | "audio";
  criterionLabel?: string;
};

export default async function ModulePage({
  params,
}: {
  params: Promise<{ moduleId: string }>;
}) {
  const { moduleId } = await params;
  const { learner, klass, sprite } = await requireLearner();
  const band = bandConfig(klass.band);

  // The module must be assigned to this learner's class.
  const assigned = await prisma.classModule.findUnique({
    where: { classId_moduleId: { classId: klass.id, moduleId } },
  });
  if (!assigned) notFound();

  const module = await prisma.module.findUnique({ where: { id: moduleId } });
  if (!module) notFound();
  if (module.board === "last-day") redirect("/last-day");
  if (module.title === "Ember Jet: Hangar Escape") redirect("/play/dragon-drop");
  if (module.title === "Letter Leaper: Moonbound") redirect(LETTER_LEAPER_PLAY_PATH);
  if (["Bebras Juniors 2025", "Bebras Castors 2025", "Bebras Juniors 2024", "Bebras Castors 2024"].includes(module.title) && module.topic === "Computational Thinking") redirect(`/play/bebras?set=${setForTitle(module.title)}`);

  // First visit starts the clock; never downgrade a completed module.
  const existingProgress = await prisma.moduleProgress.findUnique({
    where: { learnerId_moduleId: { learnerId: learner.id, moduleId } },
  });
  if (!existingProgress) {
    await prisma.moduleProgress.create({
      data: { learnerId: learner.id, moduleId, status: "IN_PROGRESS" },
    });
  }

  const [{ criteria, complete }, evidence, lastSubmission, threads, project] = await Promise.all([
    evaluateModule(learner.id, moduleId),
    prisma.evidence.findMany({
      where: { learnerId: learner.id, moduleId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.submission.findFirst({
      where: { learnerId: learner.id, moduleId, criterionId: null, feedback: { isNot: null } },
      orderBy: { createdAt: "desc" },
      include: { feedback: true },
    }),
    prisma.discussionThread.findMany({
      where: { learnerId: learner.id, moduleId },
      orderBy: { createdAt: "asc" },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          select: { id: true, authorRole: true, body: true },
        },
      },
    }),
    prisma.project.findUnique({
      where: { learnerId_moduleId: { learnerId: learner.id, moduleId } },
    }),
  ]);

  const rewrite = await prisma.reflectionRewriteRequest.findFirst({ where: { learnerId: learner.id, moduleId, fulfilledAt: null } });

  const blocks: Block[] = JSON.parse(module.contentJson || "[]");
  // Checkpoint modules (camp format) use the gated step-by-step Tutorial
  // instead of the read-then-workspace Lesson flow.
  const isTutorial = blocks.some((b) => b.type === "checkpoint");
  // Physical builds resume at their recorded construction card, not an upload.
  let initialStep: number | undefined;
  if (blocks.some(b => b.type === "assembly")) {
    const lastView = await prisma.learnerEvent.findFirst({ where: { learnerId: learner.id, moduleId, type: "step_view" }, orderBy: { createdAt: "desc" }, select: { meta: true } });
    try {
      const value = lastView ? JSON.parse(lastView.meta).step : undefined;
      if (Number.isInteger(value) && value >= 0) initialStep = value;
    } catch { /* Missing or invalid history starts at the first construction card. */ }
  }
  // Returning learners (anyone with prior work) skip straight to the activity.
  const hasActivity = complete || evidence.length > 0 || !!lastSubmission || threads.length > 0;
  const fb = rewrite ? null : lastSubmission?.feedback;
  const initialFeedback = fb
    ? {
        summary: fb.summary,
        metIds: JSON.parse(fb.metJson) as string[],
        missingIds: JSON.parse(fb.missingJson) as string[],
        nextSteps: fb.nextSteps,
        aiUsed: true,
      }
    : null;

  return (
    <main className={`mx-auto w-full max-w-2xl flex-1 px-6 py-8 ${band.textScale}`}>
      <Link
        href={module.topic ? `/learn/topic/${slugifyTopic(moduleTopic(module))}` : "/learn"}
        className="text-sm font-medium transition-colors hover:text-[var(--text)]"
        style={{ color: "var(--faint)" }}
      >
        ← {module.topic ? moduleTopic(module) : "All topics"}
      </Link>

      <header className="animate-fade-up mt-5 flex items-start gap-4">
        <span className="tile flex h-14 w-14 shrink-0 items-center justify-center rounded-[13px] text-3xl">
          {module.badgeIcon}
        </span>
        <div>
          <div className="overline mb-1.5">Module</div>
          <h1 className="text-3xl font-semibold tracking-tight">{module.title}</h1>
          <p className="muted mt-1.5 text-sm">{module.summary}</p>
        </div>
      </header>

      {isTutorial ? (
        <Tutorial
          allowReflectionFormats={klass.classCode.startsWith("WSR-")}
          key={rewrite?.id ?? "reflection"}
          rewriteRequestId={rewrite?.id ?? null}
          resetCriterionId={criteria.find(c => c.status === "NOT_STARTED" && c.decidedBy === "instructor" && ["AUDIO", "TEXT", "PHOTO"].includes(c.requiresEvidenceType ?? ""))?.id ?? null}
          moduleId={moduleId}
          badge={{ name: module.badgeName, icon: module.badgeIcon }}
          blocks={blocks}
          criteria={criteria.map((c) => ({ id: c.id, label: c.label, status: c.status }))}
          evidence={evidence.map((e) => ({ id: e.id, criterionId: e.criterionId, type: e.type, url: e.url, text: e.text, caption: e.caption }))}
          initialStep={initialStep}
          initialComplete={complete}
          hasSubmission={!rewrite && !!lastSubmission}
        />
      ) : (
        <Lesson blocks={blocks} startRevealed={hasActivity}>
          <ModuleWorkspace
            allowReflectionFormats={klass.classCode.startsWith("WSR-")}
            key={rewrite?.id ?? "reflection"}
            rewriteRequestId={rewrite?.id ?? null}
            moduleId={moduleId}
            badge={{ name: module.badgeName, icon: module.badgeIcon, description: module.badgeDescription }}
            spriteName={sprite.name}
            initialCriteria={criteria}
            initialEvidence={evidence.map((e) => ({
              id: e.id,
              type: e.type,
              text: e.text,
              url: e.url,
              caption: e.caption,
            }))}
            initialFeedback={initialFeedback}
            initialThreads={threads.map((t) => ({ id: t.id, seed: t.seed, messages: t.messages }))}
            initialComplete={complete}
            initialProject={project ? { summary: project.summary } : null}
          />
        </Lesson>
      )}

      <SpriteChat
        sprite={{
          name: sprite.name,
          avatar: sprite.avatar,
          color: sprite.color,
          avatarStyle: sprite.avatarStyle,
          avatarSeed: sprite.avatarSeed,
          avatarTraits: sprite.avatarTraits,
          avatarColors: sprite.avatarColors,
        }}
        moduleId={moduleId}
      />
    </main>
  );
}
