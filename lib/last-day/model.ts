export const MODULE_TITLE = "Last Day Wrap Up";
export const PROJECT_TYPES = [
  "Arduino/electronics",
  "3D design and printing",
  "Game or app built with AI prompts",
  "Pitch",
  "LED fidget clicker",
  "Other",
];
export const SKILLS = [
  "Coding",
  "Electronics",
  "3D design",
  "3D printing",
  "AI prompting",
  "Problem solving",
  "Teamwork",
  "Public speaking",
  "Design thinking",
];
export type Media = { id: string; caption: string; kind: "photo" | "audio" };
export type Contact = {
  id: string;
  name: string;
  role: string;
  detail: string;
  note: string;
};
export type Project = {
  id: string;
  title: string;
  type: string;
  otherType: string;
  description: string;
  built: string;
  skills: string[];
  otherSkills: string;
  session: string;
  status: string;
  media: Media[];
  contacts: Contact[];
  proud: string;
  challenge: string;
  differently: string;
  learned: string;
  confidence: string;
};
export type Portfolio = { projects: Project[]; changed: string; next: string };
export type Answers = Record<string, string | number | boolean>;
export type Staff = { id: string; label: string };
export const DEFAULT_STAFF: Staff[] = [
  { id: "lead", label: "Lead instructor" },
  { id: "room", label: "In-room instructor" },
  { id: "technical", label: "Content and technical support" },
  { id: "partners", label: "Program staff and partners" },
];
export function newProject(id = crypto.randomUUID()): Project {
  return {
    id,
    title: "",
    type: "",
    otherType: "",
    description: "",
    built: "",
    skills: [],
    otherSkills: "",
    session: "",
    status: "in progress",
    media: [],
    contacts: [],
    proud: "",
    challenge: "",
    differently: "",
    learned: "",
    confidence: "",
  };
}
export function addProject(
  portfolio: Portfolio,
  id = crypto.randomUUID(),
): Portfolio {
  return { ...portfolio, projects: [...portfolio.projects, newProject(id)] };
}
export function portfolioErrors(p: Portfolio): string[] {
  if (!p.projects.length)
    return ["Add at least one project to your portfolio."];
  return p.projects.flatMap((v, i) =>
    v.title.trim() ? [] : [`Give project ${i + 1} a title.`],
  );
}
export type Question = {
  id: string;
  section: string;
  label: string;
  type: "scale" | "text" | "select" | "boolean";
  min?: number;
  max?: number;
  low?: string;
  high?: string;
  options?: string[];
};
export const DEVELOPMENT = [
  "Confidence with technology",
  "Problem solving",
  "Creativity",
  "Public speaking and pitching",
  "Working with AI tools",
  "Teamwork",
  "Interest in a STEM career or study",
];
export function questions(staff: Staff[] = DEFAULT_STAFF): Question[] {
  const q: Question[] = [];
  const select = (
    id: string,
    section: string,
    label: string,
    options: string[],
  ) => q.push({ id, section, label, type: "select", options });
  const scale = (
    id: string,
    section: string,
    label: string,
    low = "Not at all",
    high = "Very much",
    min = 1,
    max = 5,
  ) => q.push({ id, section, label, type: "scale", low, high, min, max });
  const text = (id: string, section: string, label: string) =>
    q.push({ id, section, label, type: "text" });
  select("age", "About you", "Age band", [
    "13–14",
    "15–17",
    "Prefer not to say",
  ]);
  select("grade", "About you", "Grade", [
    "7",
    "8",
    "9",
    "10",
    "11",
    "12",
    "Other",
    "Prefer not to say",
  ]);
  select("attendance", "About you", "How many sessions did you attend?", [
    "1–3",
    "4–6",
    "7–9",
    "10–12",
    "13 or more",
    "Not sure",
  ]);
  for (const area of ["coding", "electronics", "3D design"])
    scale(
      `prior_${area}`,
      "About you",
      `Experience with ${area} before the program`,
      "None",
      "Lots",
    );
  const areas = [
    "AI prompting and game building",
    "Arduino and electronics",
    "3D design and printing",
    "Software architecture basics",
    "Pitch and capstone work",
    "LED fidget clicker",
    "Showcase",
  ];
  areas.forEach((area, i) => {
    scale(`useful_${i}`, "Program content", `${area}: usefulness`);
    scale(`enjoy_${i}`, "Program content", `${area}: enjoyment`);
  });
  scale("pace", "Program content", "The pace was…", "Too slow", "Too fast");
  scale(
    "difficulty",
    "Program content",
    "The activities were…",
    "Too easy",
    "Too hard",
  );
  text("best", "Program content", "Which part was best?");
  text("change", "Program content", "Which part should change?");
  DEVELOPMENT.forEach((skill, i) => {
    scale(
      `before_${i}`,
      "My development",
      `${skill} — before Ignite Her`,
      "Very low",
      "Very high",
    );
    scale(
      `now_${i}`,
      "My development",
      `${skill} — now`,
      "Very low",
      "Very high",
    );
  });
  [
    "I can build something from an idea",
    "I can explain my project to others",
    "I see myself in a STEM field",
  ].forEach((label, i) =>
    scale(
      `agree_${i}`,
      "My development",
      label,
      "Strongly disagree",
      "Strongly agree",
    ),
  );
  text(
    "can_now",
    "My development",
    "What can you do now that you could not do in September?",
  );
  [
    "Enjoyment",
    "Sense of belonging",
    "Felt safe to ask questions",
    "Felt heard",
  ].forEach((label, i) => scale(`feel_${i}`, "How I feel", label));
  scale("stress", "How I feel", "Stress level", "No stress", "Very stressed");
  scale(
    "recommend",
    "How I feel",
    "Would you recommend Ignite Her to a friend?",
    "Not at all likely",
    "Extremely likely",
    0,
    10,
  );
  select("followup", "How I feel", "Would you join a follow-up program?", [
    "Yes",
    "Maybe",
    "No",
  ]);
  for (const person of staff) {
    for (const aspect of ["Helpfulness", "Clarity", "Encouragement", "Respect"])
      scale(
        `staff_${person.id}_${aspect}`,
        "Instructors and team",
        `${person.label}: ${aspect.toLowerCase()}`,
      );
    text(
      `staff_${person.id}_well`,
      "Instructors and team",
      `${person.label}: what did they do well?`,
    );
    text(
      `staff_${person.id}_better`,
      "Instructors and team",
      `${person.label}: what could they do better?`,
    );
    q.push({
      id: `staff_${person.id}_private`,
      section: "Instructors and team",
      label: `Mark comments about ${person.label} “only for the director”`,
      type: "boolean",
    });
  }
  text("remember", "Wrap-up", "One thing I will remember");
  text("suggestion", "Wrap-up", "One suggestion for Cohort 2");
  q.push({
    id: "quote",
    section: "Wrap-up",
    label: "You may quote my words anonymously in reports (optional)",
    type: "boolean",
  });
  return q;
}
export function surveyErrors(a: Answers, staff: Staff[]): string[] {
  return questions(staff).flatMap((q) => {
    const v = a[q.id];
    if (v === undefined || v === "" || v === "na") return []; // skipping is allowed, not a zero
    if (
      q.type === "scale" &&
      (typeof v !== "number" ||
        !Number.isInteger(v) ||
        v < q.min! ||
        v > q.max!)
    )
      return [`Choose a valid rating for ${q.label}.`];
    if (q.type === "select" && !q.options!.includes(String(v)))
      return [`Choose an option for ${q.label}.`];
    if (q.type === "boolean" && typeof v !== "boolean")
      return [`Check your answer for ${q.label}.`];
    if (q.type === "text" && (typeof v !== "string" || v.length > 5000))
      return [`Keep ${q.label} under 5,000 characters.`];
    return [];
  });
}
export function score(responses: Answers[], staff: Staff[] = DEFAULT_STAFF) {
  const ratings = questions(staff)
    .filter((q) => q.type === "scale")
    .map((q) => {
      const values = responses
        .map((r) => r[q.id])
        .filter(
          (v): v is number =>
            typeof v === "number" &&
            Number.isFinite(v) &&
            v >= q.min! &&
            v <= q.max!,
        );
      return {
        ...q,
        count: values.length,
        average: values.length
          ? values.reduce((a, b) => a + b, 0) / values.length
          : null,
        distribution: Array.from({ length: q.max! - q.min! + 1 }, (_, i) => ({
          value: i + q.min!,
          count: values.filter((v) => v === i + q.min!).length,
        })),
      };
    });
  const nps = responses
    .map((r) => r.recommend)
    .filter(
      (v): v is number =>
        typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10,
    );
  return {
    ratings,
    npsCount: nps.length,
    nps: nps.length
      ? (100 *
          (nps.filter((v) => v >= 9).length -
            nps.filter((v) => v <= 6).length)) /
        nps.length
      : null,
    changes: DEVELOPMENT.map((skill, i) => {
      const pairs = responses.filter(
        (r) =>
          typeof r[`before_${i}`] === "number" &&
          typeof r[`now_${i}`] === "number",
      );
      return {
        skill,
        count: pairs.length,
        change: pairs.length
          ? pairs.reduce(
              (sum, r) =>
                sum + Number(r[`now_${i}`]) - Number(r[`before_${i}`]),
              0,
            ) / pairs.length
          : null,
      };
    }),
  };
}
export function csvCell(value: unknown) {
  const s = String(value ?? "");
  return (
    '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'
  );
}
export function shouldRestoreDraft(
  local: { revision: number; dirty: boolean },
  serverRevision: number,
) {
  return local.dirty && local.revision === serverRevision;
}
