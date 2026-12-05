// Additive rollout: no reset, no updates to other modules or class assignments.
import { PrismaClient } from "@prisma/client";
import { randomInt } from "node:crypto";
import { moduleWriter } from "./seed-lib.mjs";
import { lastDayModule } from "./last-day-module.mjs";
const prisma = new PrismaClient();
try {
  const demo = process.argv.includes("--demo"),
    apply = process.argv.includes("--apply");
  let klass = await prisma.class.findFirst({
    where: {
      classCode: demo ? "IGNITE-DEMO" : "IGNITE",
      org: { name: demo ? "IgniteHer Demo" : "IgniteHer" },
    },
  });
  if (demo && apply && !klass) {
    const org = await prisma.org.create({ data: { name: "IgniteHer Demo" } });
    klass = await prisma.class.create({
      data: {
        orgId: org.id,
        name: "Ignite Her fictional demo",
        classCode: "IGNITE-DEMO",
        band: "TEEN",
        minAuthTier: 1,
      },
    });
    const director = await prisma.instructor.findUnique({
      where: { email: "crachad@lainglaing.com" },
    });
    if (director)
      await prisma.instructor.update({
        where: { id: director.id },
        data: { accessOrgs: { connect: { id: org.id } } },
      });
  }
  if (!klass)
    throw new Error(
      "Class not found. Use --demo --apply to create an isolated fictional demo.",
    );
  if (!apply) {
    console.log(
      JSON.stringify({
        classCode: klass.classCode,
        module: lastDayModule.title,
        apply: false,
      }),
    );
  } else {
    const lesson = await moduleWriter(
      prisma,
      { id: klass.orgId },
      true,
    )(lastDayModule);
    const existing = await prisma.classModule.findUnique({
      where: { classId_moduleId: { classId: klass.id, moduleId: lesson.id } },
    });
    if (!existing) {
      const last = await prisma.classModule.aggregate({
        where: { classId: klass.id },
        _max: { order: true },
      });
      await prisma.classModule.create({
        data: {
          classId: klass.id,
          moduleId: lesson.id,
          order: (last._max.order ?? -1) + 1,
        },
      });
    }
    if (demo) {
      let learner = await prisma.learner.findFirst({
        where: {
          displayName: "Demo Maker (fictional)",
          roster: { some: { classId: klass.id } },
        },
      });
      if (!learner) {
        learner = await prisma.learner.create({
          data: {
            displayName: "Demo Maker (fictional)",
            pin: "2468",
            band: "TEEN",
            roster: { create: { classId: klass.id } },
          },
        });
      }
      const p = {
        id: "demo-light",
        title: "My light-up idea",
        type: "Arduino/electronics",
        otherType: "",
        description: "A fictional demo project: an LED controlled by a button.",
        built:
          "I connected an LED, resistor and button, then tested the circuit.",
        skills: ["Coding", "Electronics"],
        otherSkills: "Arduino",
        session: "Session 4",
        status: "finished",
        media: [],
        contacts: [],
        proud: "I found the loose wire and fixed it.",
        challenge: "The light stayed off. I checked each connection.",
        differently: "Label the wires first.",
        learned: "Small tests help me find problems.",
        confidence: "4",
      };
      await prisma.lastDayEntry.upsert({
        where: {
          learnerId_classId: { learnerId: learner.id, classId: klass.id },
        },
        create: {
          learnerId: learner.id,
          classId: klass.id,
          portfolioJson: JSON.stringify({
            projects: [p],
            changed: "I am more willing to try.",
            next: "Build another circuit.",
          }),
          surveyJson: JSON.stringify({
            before_0: 2,
            now_0: 4,
            recommend: 9,
            quote: false,
          }),
        },
        update: {},
      });
      console.log(
        "Fictional demo: class IGNITE-DEMO, learner Demo Maker (fictional), PIN 2468.",
      );
    }
    for (const r of await prisma.rosterEntry.findMany({
      where: { classId: klass.id },
    }))
      await prisma.lastDayAccess.upsert({
        where: {
          learnerId_classId: { learnerId: r.learnerId, classId: klass.id },
        },
        create: {
          learnerId: r.learnerId,
          classId: klass.id,
          pin: String(randomInt(100000, 1000000)),
        },
        update: {},
      });
    console.log(
      JSON.stringify({
        classId: klass.id,
        classCode: klass.classCode,
        moduleId: lesson.id,
        title: lesson.title,
      }),
    );
  }
} finally {
  await prisma.$disconnect();
}
