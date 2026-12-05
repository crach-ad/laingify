/* eslint-disable @next/next/no-img-element -- authenticated media must bypass the public image optimizer */
"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { compressImage } from "@/lib/client-image";
import {
  addProject,
  newProject,
  PROJECT_TYPES,
  SKILLS,
  questions,
  shouldRestoreDraft,
  DEFAULT_STAFF,
  type Portfolio,
  type Project,
  type Answers,
  type Staff,
  type Media,
} from "@/lib/last-day/model";
import PortfolioPreview from "./PortfolioPreview";
import s from "./wrap.module.css";
type State = {
  learnerId: string;
  classId: string;
  name: string;
  config: Staff[];
  portfolio: Portfolio;
  answers: Answers;
  revision: number;
  portfolioSubmittedAt?: string | null;
  surveySubmittedAt?: string | null;
};
type Draft = {
  portfolio: Portfolio;
  answers: Answers;
  revision: number;
  dirty: boolean;
};
async function api(action: string, body?: unknown) {
  const response = await fetch(
    `/api/last-day/${action}`,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Please try again.");
  return result;
}
function Field({
  label,
  value,
  onChange,
  area = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  area?: boolean;
}) {
  return (
    <label className={s.field}>
      {label}
      {area ? (
        <textarea
          maxLength={10000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          maxLength={2000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
const empty = (): State => ({
  learnerId: "demo",
  classId: "demo",
  name: "Demo maker",
  config: DEFAULT_STAFF,
  portfolio: {
    projects: [
      {
        ...newProject(),
        title: "My light-up idea",
        type: "Arduino/electronics",
        description: "A small light that responds to a button.",
        skills: ["Coding", "Electronics"],
      },
    ],
    changed: "",
    next: "",
  },
  answers: {},
  revision: 0,
});
export default function WrapUp({ demo = false }: { demo?: boolean }) {
  const [state, setState] = useState<State | null>(null),
    [view, setView] = useState("portfolio"),
    [status, setStatus] = useState("Loading your private workspace…"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [conflict, setConflict] = useState<Draft | null>(null),
    [previous, setPrevious] = useState<
      { id: string; title: string; caption: string | null }[]
    >([]),
    [picker, setPicker] = useState<string | null>(null),
    [recording, setRecording] = useState<string | null>(null),
    [surveySection, setSurveySection] = useState(0);
  const [pin, setPin] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null),
    [confirmSubmit, setConfirmSubmit] = useState(false);
  const current = useRef<State | null>(null),
    dirty = useRef(false),
    version = useRef(0),
    saving = useRef<Promise<boolean> | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    recordTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    blocked = useRef(false);
  const key = (v: State) => `last-day:${v.classId}:${v.learnerId}`;
  function cache(v: State, isDirty: boolean) {
    try {
      localStorage.setItem(
        key(v),
        JSON.stringify({
          portfolio: v.portfolio,
          answers: v.surveySubmittedAt ? {} : v.answers,
          revision: v.revision,
          dirty: isDirty,
        }),
      );
    } catch {
      setError(
        "Device storage is full. Keep this page open and reconnect to save your draft.",
      );
    }
  }
  function publish(v: State) {
    current.current = v;
    setState(v);
  }
  function edit(patch: Partial<State>) {
    if (!current.current) return;
    const v = { ...current.current, ...patch };
    dirty.current = true;
    version.current++;
    publish(v);
    cache(v, true);
    setStatus("Changes saved on this device · syncing…");
  }
  useEffect(() => {
    let active = true;
    (demo ? Promise.resolve(empty()) : api("state"))
      .then((server: State) => {
        if (!active) return;
        let local: Draft | null = null;
        try {
          local = JSON.parse(localStorage.getItem(key(server)) ?? "null");
        } catch {}
        if (local && (demo || shouldRestoreDraft(local, server.revision))) {
          server = {
            ...server,
            ...(demo ? { revision: local.revision } : {}),
            portfolio: local.portfolio,
            answers: server.surveySubmittedAt ? server.answers : local.answers,
          };
          dirty.current = true;
          setStatus("Recovered your draft · syncing…");
        } else if (local?.dirty) {
          setConflict(local);
          blocked.current = true;
          setStatus("A saved draft needs your attention.");
        } else setStatus("Saved");
        publish(server);
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      if (recordTimer.current) clearTimeout(recordTimer.current);
    };
  }, [demo]); // initial authenticated state only
  async function save(action = "save"): Promise<boolean> {
    if (saving.current) {
      await saving.current;
      if (action === "save") return false;
    }
    const snapshot = current.current;
    if (!snapshot || blocked.current) return false;
    if (action === "save" && !dirty.current) return true;
    const stamp = version.current;
    const task = (async () => {
      setBusy(true);
      setStatus("Saving…");
      try {
        const result = demo
          ? await Promise.resolve({
              revision: snapshot.revision + 1,
              portfolioSubmittedAt:
                action === "portfolio-submit"
                  ? new Date().toISOString()
                  : snapshot.portfolioSubmittedAt,
              surveySubmittedAt:
                action === "survey-submit"
                  ? new Date().toISOString()
                  : snapshot.surveySubmittedAt,
            })
          : await api(action, {
              portfolio: snapshot.portfolio,
              answers: snapshot.answers,
              revision: snapshot.revision,
            });
        const next = { ...current.current!, ...result };
        publish(next);
        dirty.current = version.current !== stamp;
        cache(next, dirty.current);
        setStatus(dirty.current ? "Saving newer changes…" : "Saved");
        setError("");
        return true;
      } catch (e) {
        const message = (e as Error).message;
        setError(message);
        setStatus("Not synced · draft kept on this device");
        if (message.includes("another tab")) {
          blocked.current = true;
        }
        return false;
      } finally {
        setBusy(false);
        saving.current = null;
      }
    })();
    saving.current = task;
    return task;
  }
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      if (dirty.current && !saving.current && !blocked.current)
        void saveRef.current();
    }, 1800);
    const online = () => void saveRef.current();
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", unload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  function project(id: string, patch: Partial<Project>) {
    const p = current.current!.portfolio;
    edit({
      portfolio: {
        ...p,
        projects: p.projects.map((v) => (v.id === id ? { ...v, ...patch } : v)),
      },
    });
  }
  async function attach(id: string, data: string) {
    let last: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const media: Media = await api("upload", { data });
        const p = current.current!.portfolio.projects.find((p) => p.id === id);
        if (p) project(id, { media: [...p.media, media] });
        return;
      } catch (e) {
        last = e;
        if (attempt < 2)
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    throw last;
  }
  async function removeMedia(projectId: string, mediaId: string) {
    const item = current.current!.portfolio.projects.find(p => p.id === projectId)!;
    project(projectId, { media: item.media.filter(m => m.id !== mediaId) });
    if (await save()) {
      if (!current.current!.portfolio.projects.some(p => p.media.some(m => m.id === mediaId))) {
        try { await api("remove-media", { id: mediaId }); } catch(e) { setError((e as Error).message); }
      }
    }
  }
  async function files(id: string, list: FileList | null) {
    if (!list) return;
    if (demo) {
      setError(
        "Uploads are available in the signed-in module; this demo has no server data.",
      );
      return;
    }
    setUploading(true);
    try {
      for (const file of Array.from(list)) {
        const data = await compressImage(file, 1280, 0.78);
        await attach(id, data);
      }
    } catch (e) {
      setError(
        `${(e as Error).message} The upload was retried; choose the file again when connected.`,
      );
    } finally {
      setUploading(false);
    }
  }
  async function voice(id: string) {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      const rec = new MediaRecorder(
        stream,
        mime ? { mimeType: mime } : undefined,
      );
      recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(null);
        if (recordTimer.current) clearTimeout(recordTimer.current);
        const blob = new Blob(chunks, { type: rec.mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          setUploading(true);
          attach(id, String(reader.result))
            .catch((e) => setError(e.message))
            .finally(() => setUploading(false));
        };
        reader.readAsDataURL(blob);
      };
      rec.start();
      setRecording(id);
      recordTimer.current = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 60000);
    } catch {
      setError("Microphone unavailable. You can type your reflection instead.");
    }
  }
  if (!state)
    return (
      <main className={s.wrap}>
        <h1>Last Day Wrap Up</h1>
        <p role="status">{error || status}</p>
        {error && (
          <>
            <p className={s.notice}>
              To keep your portfolio private, enter the wrap-up code your
              instructor gives you.
            </p>
            <label className={s.field}>
              Your private wrap-up code
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            </label>
            <button
              onClick={async () => {
                try {
                  await api("unlock", { pin });
                  window.location.reload();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Open my workspace
            </button>{" "}
            <Link href="/join">Classroom sign-in →</Link>
          </>
        )}
      </main>
    );
  const qs = questions(state.config),
    sections = [...new Set(qs.map((q) => q.section))];
  return (
    <main className={s.wrap}>
      <div className={`${s.top} ${s.noPrint}`}>
        <Link href="/learn">← My modules</Link>
        <span>IGNITE HER / DECEMBER 5</span>
        <span role="status" aria-live="polite">
          {status}
        </span>
      </div>
      <header className={`${s.hero} ${s.noPrint}`}>
        <p>YOUR IDEAS. YOUR GROWTH. YOUR NEXT CHAPTER.</p>
        <h1>Last Day Wrap Up</h1>
        <p>
          You made things. You tried things. You grew. Bring your projects
          together, reflect on your journey, then tell us how Ignite Her felt
          for you.
        </p>
        <p>
          1 · Portfolio & reflection → 2 · Program survey → 🏅 Program Finisher
        </p>
      </header>
      {demo && (
        <p className={`${s.notice} ${s.noPrint}`}>
          Demo workspace · fictional student · no classroom data is changed.
        </p>
      )}
      {error && (
        <div className={`${s.notice} ${s.error} ${s.noPrint}`} role="alert">
          {error} <button onClick={() => void save()}>Retry save</button>{" "}
          {error.includes("another tab") && (
            <button onClick={() => window.location.reload()}>
              Reload and compare drafts
            </button>
          )}
        </div>
      )}
      {conflict && (
        <div className={s.notice}>
          <p>
            There are different drafts on this device and the server. Your
            server copy is shown below. Review the recovered copy before
            replacing it.
          </p>
          <details>
            <summary>Show recovered project titles</summary>
            {conflict.portfolio.projects.map((p) => (
              <p key={p.id}>{p.title || "Untitled"}</p>
            ))}
          </details>
          <button
            onClick={() => {
              blocked.current = false;
              edit({
                portfolio: conflict.portfolio,
                answers: state.surveySubmittedAt
                  ? state.answers
                  : conflict.answers,
              });
              setConflict(null);
            }}
          >
            Use recovered draft
          </button>
          <button
            onClick={() => {
              blocked.current = false;
              cache(state, false);
              setConflict(null);
              setStatus("Saved");
            }}
          >
            Keep server draft
          </button>
        </div>
      )}
      <nav className={`${s.nav} ${s.noPrint}`} aria-label="Wrap-up parts">
        {["portfolio", "survey", "preview"].map((v) => (
          <button
            key={v}
            aria-pressed={view === v}
            disabled={v === "survey" && !state.portfolioSubmittedAt}
            onClick={() => setView(v)}
          >
            {v === "portfolio"
              ? "1. My portfolio"
              : v === "survey"
                ? "2. Program survey"
                : "Preview & PDF"}
          </button>
        ))}
      </nav>
      {view === "preview" ? (
        <PortfolioPreview portfolio={state.portfolio} name={state.name} />
      ) : view === "portfolio" ? (
        <>
          <p className={s.notice}>
            Your portfolio and photos are private to you and program staff.
            Contacts are optional and stay out of the printable preview. Survey
            answers are visible only to the director. Add only details you need,
            and ask before uploading someone else’s photo.
          </p>
          {state.portfolio.projects.map((p, index) => (
            <article className={s.card} key={p.id}>
              <div className={s.top}>
                <h2>
                  Project {index + 1} · {p.title || "Your next idea"}
                </h2>
                <button
                  disabled={uploading || !!recording}
                  onClick={() => setRemoveId(p.id)}
                >
                  Remove project
                </button>
              </div>
              {removeId === p.id && (
                <div className={s.notice} role="alert">
                  <p>
                    Remove this project and its details from your portfolio?
                  </p>
                  <button
                    onClick={() => {
                      edit({
                        portfolio: {
                          ...state.portfolio,
                          projects: state.portfolio.projects.filter(
                            (v) => v.id !== p.id,
                          ),
                        },
                      });
                      setRemoveId(null);
                    }}
                  >
                    Yes, remove project
                  </button>{" "}
                  <button onClick={() => setRemoveId(null)}>
                    Keep project
                  </button>
                </div>
              )}
              <div className={s.grid}>
                <Field
                  label="Project title (required)"
                  value={p.title}
                  onChange={(title) => project(p.id, { title })}
                />
                <label className={s.field}>
                  Project type
                  <select
                    value={p.type}
                    onChange={(e) => project(p.id, { type: e.target.value })}
                  >
                    <option value="">Choose a type</option>
                    {PROJECT_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
              {p.type === "Other" && (
                <Field
                  label="What kind of project?"
                  value={p.otherType}
                  onChange={(otherType) => project(p.id, { otherType })}
                />
              )}
              <Field
                label="A short description"
                area
                value={p.description}
                onChange={(description) => project(p.id, { description })}
              />
              <Field
                label="What I built or did"
                area
                value={p.built}
                onChange={(built) => project(p.id, { built })}
              />
              <fieldset>
                <legend>Tools and skills I used</legend>
                <div className={s.tags}>
                  {SKILLS.map((skill) => (
                    <label key={skill}>
                      <input
                        type="checkbox"
                        checked={p.skills.includes(skill)}
                        onChange={(e) =>
                          project(p.id, {
                            skills: e.target.checked
                              ? [...p.skills, skill]
                              : p.skills.filter((v) => v !== skill),
                          })
                        }
                      />
                      {skill}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field
                label="Other tools or skills"
                value={p.otherSkills}
                onChange={(otherSkills) => project(p.id, { otherSkills })}
              />
              <div className={s.grid}>
                <Field
                  label="Date or session"
                  value={p.session}
                  onChange={(session) => project(p.id, { session })}
                />
                <label className={s.field}>
                  Status
                  <select
                    value={p.status}
                    onChange={(e) => project(p.id, { status: e.target.value })}
                  >
                    <option value="in progress">In progress</option>
                    <option value="finished">Finished</option>
                  </select>
                </label>
              </div>
              <h3>Photos & voice notes</h3>
              <p className={s.muted}>
                Photos shrink before uploading. Voice notes can be up to one
                minute. Uploads retry automatically.
              </p>
              <div className={s.grid}>
                <label className={s.field}>
                  Choose photos from your gallery
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading || demo}
                    onChange={(e) => {
                      void files(p.id, e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                <label className={s.field}>
                  Take a photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploading || demo}
                    onChange={(e) => {
                      void files(p.id, e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              <div className={s.nav}>
                <button
                  disabled={demo || uploading}
                  onClick={() => {
                    setPicker(p.id);
                    api("previous")
                      .then((r) => setPrevious(r.photos))
                      .catch((e) => setError(e.message));
                  }}
                >
                  Choose from earlier modules
                </button>
                <button
                  disabled={
                    demo || uploading || (!!recording && recording !== p.id)
                  }
                  onClick={() => void voice(p.id)}
                >
                  {recording === p.id
                    ? "Stop recording"
                    : "Record a reflection"}
                </button>
              </div>
              {uploading && (
                <p role="status">Uploading… keep this page open.</p>
              )}
              {picker === p.id && (
                <div className={s.notice}>
                  <h3>Earlier photos</h3>
                  {!previous.length && <p>No earlier photos found.</p>}
                  {previous.map((photo) => (
                    <button
                      key={photo.id}
                      disabled={uploading}
                      onClick={async () => {
                        setUploading(true);
                        try {
                          const media = await api("import", {
                            evidenceId: photo.id,
                          });
                          const latest =
                            current.current!.portfolio.projects.find(
                              (v) => v.id === p.id,
                            )!;
                          project(p.id, { media: [...latest.media, media] });
                          setPicker(null);
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setUploading(false);
                        }
                      }}
                    >
                      <img src={`/api/last-day/previous-media?id=${photo.id}`} alt={photo.caption || "Earlier project photo"} width={160} height={100} />{photo.title} · {photo.caption || "Photo"}
                    </button>
                  ))}
                  <button onClick={() => setPicker(null)}>Close picker</button>
                </div>
              )}
              <div className={s.photos}>
                {p.media.map((m) => (
                  <figure key={m.id}>
                    {m.kind === "photo" ? (
                      <img
                        src={`/api/last-day/media?id=${m.id}`}
                        alt={m.caption || "Project photo"}
                      />
                    ) : (
                      <audio controls src={`/api/last-day/media?id=${m.id}`} />
                    )}
                    <Field
                      label="Caption"
                      value={m.caption}
                      onChange={(caption) =>
                        project(p.id, {
                          media: p.media.map((v) =>
                            v.id === m.id ? { ...v, caption } : v,
                          ),
                        })
                      }
                    />
                    <button disabled={busy} onClick={() => void removeMedia(p.id, m.id)}>Remove {m.kind}</button>
                  </figure>
                ))}
              </div>
              <details>
                <summary>
                  Contacts · optional, visible only to you and program staff
                </summary>
                <p className={s.muted}>
                  People who helped or are connected to this project. Email or
                  phone is optional.
                </p>
                {p.contacts.map((c) => (
                  <div className={s.card} key={c.id}>
                    {(
                      [
                        ["name", "Name"],
                        ["role", "Role or relationship"],
                        ["detail", "Email or phone (optional)"],
                        ["note", "Note"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field
                        key={key}
                        label={label}
                        value={c[key]}
                        onChange={(value) =>
                          project(p.id, {
                            contacts: p.contacts.map((v) =>
                              v.id === c.id ? { ...v, [key]: value } : v,
                            ),
                          })
                        }
                      />
                    ))}
                    <button
                      onClick={() =>
                        project(p.id, {
                          contacts: p.contacts.filter((v) => v.id !== c.id),
                        })
                      }
                    >
                      Remove contact
                    </button>
                  </div>
                ))}
                <button
                  onClick={() =>
                    project(p.id, {
                      contacts: [
                        ...p.contacts,
                        {
                          id: crypto.randomUUID(),
                          name: "",
                          role: "",
                          detail: "",
                          note: "",
                        },
                      ],
                    })
                  }
                >
                  Add another contact
                </button>
              </details>
              <h3>What this project taught me</h3>
              <div className={s.grid}>
                {(
                  [
                    ["proud", "What are you proudest of?"],
                    [
                      "challenge",
                      "What was hard, and how did you get through it?",
                    ],
                    ["differently", "What would you do differently?"],
                    ["learned", "What did you learn?"],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    area
                    label={label}
                    value={p[key]}
                    onChange={(value) => project(p.id, { [key]: value })}
                  />
                ))}
              </div>
              <label className={s.field}>
                How confident do you feel using these skills? (1 = just
                starting, 5 = very confident)
                <select
                  value={p.confidence}
                  onChange={(e) =>
                    project(p.id, { confidence: e.target.value })
                  }
                >
                  <option value="">Choose a rating (optional)</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </article>
          ))}
          <button
            onClick={() => edit({ portfolio: addProject(state.portfolio) })}
          >
            ＋ Add another project
          </button>
          <section className={s.card}>
            <h2>My bigger picture</h2>
            <Field
              area
              label="How have I changed since September?"
              value={state.portfolio.changed}
              onChange={(changed) =>
                edit({ portfolio: { ...state.portfolio, changed } })
              }
            />
            <Field
              area
              label="What will I do next?"
              value={state.portfolio.next}
              onChange={(next) =>
                edit({ portfolio: { ...state.portfolio, next } })
              }
            />
          </section>
          <div className={s.sticky}>
            <span>
              {state.portfolioSubmittedAt
                ? "Portfolio completed · you can still update it"
                : "Ready for the next part?"}
            </span>
            <button
              className={s.primary}
              disabled={busy || uploading || !!recording || !!conflict}
              onClick={async () => {
                if (
                  !state.portfolio.projects.length ||
                  state.portfolio.projects.some((p) => !p.title.trim())
                ) {
                  setError(
                    "Add at least one project and give each project a title.",
                  );
                  return;
                }
                if (await save("portfolio-submit")) setView("survey");
              }}
            >
              Save portfolio & continue →
            </button>
          </div>
        </>
      ) : (
        <section>
          <p className={s.notice}>
            Honest answers help us improve. Every question is optional; choose
            “Skip / not applicable” when needed. Only Crachad, the director, can
            read your answers. Once you submit, your survey is locked. It is
            never shown to other students.
          </p>
          {state.surveySubmittedAt ? (
            <div className={s.hero}>
              <h2>🏅 Program Finisher</h2>
              <p>
                Your portfolio and survey are complete. Thank you for being part
                of Ignite Her.
              </p>
            </div>
          ) : null}
          <div className={s.nav}>
            {sections.map((section, i) => (
              <button
                key={section}
                aria-pressed={surveySection === i}
                onClick={() => setSurveySection(i)}
              >
                {i + 1}. {section}
              </button>
            ))}
          </div>
          <section className={s.card}>
            <h2>{sections[surveySection]}</h2>
            <fieldset disabled={!!state.surveySubmittedAt}>
              {qs
                .filter((q) => q.section === sections[surveySection])
                .map((q) =>
                  q.type === "text" ? (
                    <Field
                      key={q.id}
                      area
                      label={q.label}
                      value={String(state.answers[q.id] ?? "")}
                      onChange={(value) =>
                        edit({ answers: { ...state.answers, [q.id]: value } })
                      }
                    />
                  ) : q.type === "boolean" ? (
                    <label className={s.field} key={q.id}>
                      <span>
                        <input
                          type="checkbox"
                          checked={state.answers[q.id] === true}
                          onChange={(e) =>
                            edit({
                              answers: {
                                ...state.answers,
                                [q.id]: e.target.checked,
                              },
                            })
                          }
                        />{" "}
                        {q.label}
                      </span>
                    </label>
                  ) : q.type === "select" ? (
                    <label className={s.field} key={q.id}>
                      {q.label}
                      <select
                        value={String(state.answers[q.id] ?? "")}
                        onChange={(e) =>
                          edit({
                            answers: {
                              ...state.answers,
                              [q.id]: e.target.value,
                            },
                          })
                        }
                      >
                        <option value="">Skip / not applicable</option>
                        {q.options!.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <fieldset className={s.scale} key={q.id}>
                      <legend>{q.label}</legend>
                      <div>
                        <p className={s.muted}>
                          {q.min} = {q.low} · {q.max} = {q.high}
                        </p>
                        {Array.from(
                          { length: q.max! - q.min! + 1 },
                          (_, i) => i + q.min!,
                        ).map((n) => (
                          <label key={n}>
                            <input
                              type="radio"
                              name={q.id}
                              checked={state.answers[q.id] === n}
                              onChange={() =>
                                edit({
                                  answers: { ...state.answers, [q.id]: n },
                                })
                              }
                            />
                            {n}
                          </label>
                        ))}
                        <label>
                          <input
                            type="radio"
                            name={q.id}
                            checked={!Number.isFinite(state.answers[q.id])}
                            onChange={() =>
                              edit({
                                answers: { ...state.answers, [q.id]: "na" },
                              })
                            }
                          />
                          Skip / not applicable
                        </label>
                      </div>
                    </fieldset>
                  ),
                )}
            </fieldset>
          </section>
          <div className={s.sticky}>
            <button
              disabled={surveySection === 0}
              onClick={() => setSurveySection(surveySection - 1)}
            >
              ← Back
            </button>
            {surveySection < sections.length - 1 ? (
              <button onClick={() => setSurveySection(surveySection + 1)}>
                Next section →
              </button>
            ) : (
              <button
                className={s.primary}
                disabled={busy || !!state.surveySubmittedAt || !!conflict}
                onClick={() => setConfirmSubmit(true)}
              >
                Submit survey & finish
              </button>
            )}
          </div>
          {confirmSubmit && !state.surveySubmittedAt && (
            <div className={s.notice} role="alert">
              <h3>Ready to submit?</h3>
              <p>
                Your survey answers will be locked after you submit. You can
                keep reviewing them first.
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  if (await save("survey-submit")) setConfirmSubmit(false);
                }}
              >
                Yes, submit my survey
              </button>{" "}
              <button onClick={() => setConfirmSubmit(false)}>
                Keep reviewing
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
