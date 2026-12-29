import {
  codeHosts,
  intakes,
  defaultIntake,
  inferenceProviders,
  defaultInference,
} from "@cogs/contracts/providers";
import { HarnessPicker, useHarnessCatalog } from "./HarnessPicker.jsx";
import { RepositoryAccounts } from "./RepositoryAccounts.jsx";
import { ConnectionTest, useConnectionTest } from "./ConnectionTest.jsx";
import { resolveSelection } from "./harness-selection.js";
import { createSdk } from "@cogs/sdk";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronRight,
  LogOut,
  Plus,
  Factory,
  FolderGit2,
  Building2,
  Activity,
  Play,
  Settings2,
  Search,
  GitCommitHorizontal,
  CheckCircle2,
  Inbox,
  CircleDashed,
  CircleHelp,
  CircleX,
  Flag,
  Clock3,
  Menu,
  X,
  ListFilter,
  ListTree,
  Boxes,
  ChevronDown,
  BookOpen,
  Radio,
  CircleAlert,
  FileCode2,
  RotateCw,
  ShieldCheck,
  ArrowUpRight,
  Waypoints,
  GitBranch,
  Layers,
  KeyRound,
  BrainCircuit,
} from "lucide-react";
import { Brand, Assembly } from "./Art.jsx";
import { groupByTicket } from "./runHistory.js";
import {
  formatRepositoryRemote,
  parseRepositoryRemote,
} from "./repository-remote.js";
import "./style.css";

const intakeName = (item) => intakes[item.intakeProvider ?? defaultIntake].name;
const hookPath = (item) =>
  "/hooks/" + (item.intakeProvider ?? defaultIntake) + "/" + item.id;
function IntakeIcon({ item }) {
  return (item.intakeProvider ?? defaultIntake) === "linear" ? (
    <span className="linear" />
  ) : (
    <Waypoints size={14} />
  );
}

const triggerNames = {
  issue_created: "Issue created",
  comment_reply: "Comment reply",
  issue_labeled: "Label added",
};
const statusNames = {
  intake: "Intake",
  triage: "In triage",
  review: "Needs review",
  context: "Needs context",
  accepted: "Accepted",
  declined: "Declined",
};
const icons = {
  intake: Inbox,
  triage: CircleDashed,
  review: CircleAlert,
  context: CircleHelp,
  accepted: CheckCircle2,
  declined: CircleX,
};
const date = (t) => new Date(t).toLocaleString();
function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  return s < 10
    ? "Just now"
    : s < 60
      ? Math.floor(s) + "s ago"
      : s < 3600
        ? Math.floor(s / 60) + "m ago"
        : s < 86400
          ? Math.floor(s / 3600) + "h ago"
          : Math.floor(s / 86400) + "d ago";
}
const api = createSdk();
function Status({ value }) {
  const Icon = icons[value];
  return (
    <span className={"badge " + value}>
      <Icon size={14} />
      {statusNames[value]}
    </span>
  );
}
function ErrorText({ error }) {
  return error ? (
    <div role="alert" className="error">
      {error}
    </div>
  ) : null;
}
function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function perform(work) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, perform };
}
function Login({ session, refresh }) {
  const { busy, error, perform } = useAction();
  const login = (data) =>
    perform(async () => {
      await api.login(data);
      await refresh();
    });
  const setup = session.setup;
  return (
    <main className="login">
      <section className="art">
        <Brand />
        <Assembly />
        <div>
          <span className="eyebrow">SPINNING COGS &nbsp; / &nbsp; 01</span>
          <h2>Software factory console</h2>
        </div>
      </section>
      <section className="entry">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            login({ ...Object.fromEntries(new FormData(e.target)), setup });
          }}
        >
          <div className="symbol">
            <KeyRound />
          </div>
          <h1>{setup ? "Set up your admin account" : "Welcome back"}</h1>
          <p>
            {setup
              ? "Create the local account that will manage your projects and factories."
              : "Sign in with your " +
                session.provider +
                " account to manage your projects and factories."}
          </p>
          <label>
            Email address
            <input
              type="email"
              name="email"
              placeholder="you@company.com"
              autoComplete="username"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              placeholder={
                setup ? "At least 12 characters" : "Enter your password"
              }
              autoComplete={setup ? "new-password" : "current-password"}
              minLength={setup ? 12 : 1}
              required
            />
          </label>
          <ErrorText error={error} />
          <button className="primary" disabled={busy}>
            {setup ? "Create account" : "Sign in"}
            <ArrowRight />
          </button>
          {session.demoEnabled && (
            <>
              <div className="divider">or</div>
              <button
                type="button"
                onClick={() => login({ demo: true })}
                disabled={busy}
              >
                <Play />
                Explore demo factory
              </button>
              <small>Uses sample tickets in a separate local workspace.</small>
            </>
          )}
        </form>
      </section>
    </main>
  );
}

function Org({ org, save, setup }) {
  const { busy, error, perform } = useAction();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        perform(async () => {
          await api.saveOrganisation(data);
          await save();
        });
      }}
    >
      <label>
        Organisation name
        <input
          required
          name="name"
          defaultValue={org?.name}
          placeholder="Acme Studio"
          maxLength={100}
        />
      </label>
      <label>
        What does your organisation do?
        <textarea
          name="description"
          maxLength={500}
          defaultValue={org?.description}
          placeholder="Products, customers and team focus"
        />
      </label>
      <ErrorText error={error} />
      <button disabled={busy} className="primary">
        {setup ? "Save and continue" : "Save details"}
        <ArrowRight />
      </button>
    </form>
  );
}
function CredentialHelp({ title, href, link, children }) {
  return (
    <details className="credential-help">
      <summary>{title}</summary>
      <ol>{children}</ol>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {link}
        <ArrowUpRight aria-hidden="true" />
      </a>
    </details>
  );
}

function Inference({ current, save, setup }) {
  const legacy = current?.provider === "codex";
  const savedProvider = legacy
    ? "native"
    : (current?.provider ?? defaultInference);
  const [provider, setProvider] = useState(savedProvider);
  const protocol = inferenceProviders[provider];
  const native = provider === "native";
  const catalog = useHarnessCatalog(api.discoverHarnesses, native);
  const [choice, setChoice] = useState(null);
  const savedSelection =
    savedProvider === "native"
      ? {
          harness: legacy
            ? catalog.harnesses.find((h) => h.codexDefault)?.id
            : current.harness,
          model: current.model,
          thinkingLevel: current.thinkingLevel,
        }
      : null;
  const selection = resolveSelection(
    catalog.harnesses,
    choice ?? savedSelection,
  );
  const ready = !native || selection.valid;
  const [baseUrl, setUrl] = useState(current?.baseUrl || "");
  const [model, setModel] = useState(current?.model || "");
  const [key, setKey] = useState("");
  const connection = useConnectionTest(api.streamTestInference);
  const testId = connection.test?.result?.testId;
  const testing = connection.test && !connection.test.finished;
  const { busy, error, perform } = useAction();
  const reuse =
    current &&
    !current.incomplete &&
    provider === (current.provider ?? defaultInference) &&
    baseUrl.trim().replace(/\/+$/, "") === current.baseUrl;
  const input = native
    ? { provider, ...selection.value, enabled: true }
    : {
        provider,
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        enabled: true,
        ...(key.trim() ? { key: key.trim() } : {}),
      };
  return (
    <form
      onChange={connection.clear}
      onSubmit={(event) => {
        event.preventDefault();
        const test = event.nativeEvent.submitter?.value === "test";
        if (!ready) return;
        perform(async () => {
          if (test) {
            await connection.run(input);
          } else {
            try {
              await api.saveInference({ ...input, testId });
            } finally {
              connection.clear();
            }
            await save();
          }
        });
      }}
    >
      <div className="inference-summary">
        <BrainCircuit aria-hidden="true" />
        <div>
          <b>Organisation triage</b>
          <small>
            {current?.incomplete
              ? "Review the model and reconnect your provider."
              : current?.enabled
                ? "Active · " +
                  current.model +
                  (current.thinkingLevel
                    ? " · " + current.thinkingLevel + " thinking"
                    : "")
                : "Connect a model to continue."}
          </small>
        </div>
      </div>
      <p>Choose a model for all factories in this organisation.</p>
      <fieldset disabled={busy} className="inference-fields">
        <label>
          Inference provider
          <select
            value={provider}
            onChange={(e) => {
              const next = e.target.value;
              setProvider(next);
              setChoice(null);
              const saved = current && next === savedProvider;
              setUrl(
                saved ? current.baseUrl : inferenceProviders[next].baseUrl,
              );
              setKey("");
              setModel(saved ? current.model : "");
            }}
          >
            {Object.entries(inferenceProviders)
              .filter(([id]) => id !== "codex")
              .map(([id, info]) => (
                <option key={id} value={id}>
                  {info.name}
                </option>
              ))}
          </select>
        </label>
        {native ? (
          <>
            <HarnessPicker
              catalog={catalog}
              selection={selection}
              onChange={(value) => {
                setChoice(
                  value.harness === savedSelection?.harness &&
                    selection.value.harness !== value.harness
                    ? null
                    : value,
                );
              }}
            />
            <small>
              Run the API and worker with the same signed-in profile.
            </small>
          </>
        ) : (
          <>
            <label>
              API base URL
              <input
                type="url"
                required
                maxLength={500}
                value={baseUrl}
                placeholder="https://api.example.com/v1"
                autoComplete="off"
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <small>
              Use a public HTTPS endpoint. We append{" "}
              <code>{protocol.path}</code>.
            </small>
            <label>
              Model ID
              <input
                required
                maxLength={160}
                value={model}
                placeholder="Model ID from your provider"
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
            <label>
              API key
              <input
                type="password"
                required={!reuse}
                maxLength={4096}
                autoComplete="new-password"
                placeholder={
                  reuse ? "Saved · leave blank to keep" : "Provider API key"
                }
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <details className="credential-help">
              <summary>Where do I get these settings?</summary>
              <ol>
                <li>
                  Open your provider’s console and create a project API key with
                  model inference access. Set a spending limit if available.
                </li>
                <li>
                  Copy the base URL and exact ID of a model that can return
                  JSON.
                </li>
                <li>
                  Paste the key here. The server encrypts it and requires a new
                  key if you change the provider or endpoint.
                </li>
              </ol>
            </details>
          </>
        )}
        <small>
          Triage sends the ticket title, description, triggering reply and added
          context to this provider, including simulated tickets. Each connection
          test uses subscription allowance or API credits.
        </small>
      </fieldset>
      <ErrorText error={error} />
      <button type="submit" value="test" disabled={busy || !ready}>
        <RotateCw />
        {testing ? "Testing connection…" : "Test connection"}
      </button>
      {connection.test && (
        <ConnectionTest
          key={connection.test.started}
          test={connection.test}
          input={input}
        />
      )}
      <button
        type="submit"
        value="save"
        className="primary"
        disabled={busy || !ready}
      >
        {busy && !testing
          ? "Working…"
          : testId
            ? setup
              ? "Save and continue"
              : "Save"
            : setup
              ? "Test, save and continue"
              : "Test and save"}
      </button>
      {!setup && current && (
        <button
          type="button"
          className="remove-ai"
          disabled={busy}
          onClick={() => {
            if (
              window.confirm(
                "Remove this connection? Tickets will require manual review until you reconnect AI.",
              )
            )
              perform(async () => {
                await api.removeInference({});
                await save();
              });
          }}
        >
          Remove connection
        </button>
      )}
    </form>
  );
}

function useRepository(current) {
  const [{ remote, repositoryId }, set] = useState(() => ({
    remote: formatRepositoryRemote(current),
    repositoryId: current?.repositoryId,
  }));
  const parsed = parseRepositoryRemote(remote);
  return {
    remote,
    repository: parsed && repositoryId ? { ...parsed, repositoryId } : parsed,
    change: (remote, repositoryId) => set({ remote, repositoryId }),
  };
}

function RepositoryFields({ remote, repository, change }) {
  const [verified, setVerified] = useState(null);
  const { busy, error, perform } = useAction();
  return (
    <>
      <RepositoryAccounts
        api={api}
        resetTest={setVerified}
        repository={repository}
        change={(value, id) => {
          setVerified(null);
          change(value, id);
        }}
      />
      <label>
        {repository?.repositoryId
          ? "Authorized Git remote URL"
          : "Git remote URL"}
        <input
          readOnly={!!repository?.repositoryId}
          value={remote}
          placeholder="https://github.com/owner/repository.git"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={repository === undefined}
          onChange={(e) => {
            setVerified(null);
            change(e.target.value);
          }}
        />
      </label>
      {repository?.repositoryId ? (
        <button
          type="button"
          onClick={() => {
            setVerified(null);
            change("");
          }}
        >
          Clear selection
        </button>
      ) : (
        <small>
          Enter a public GitHub or GitLab HTTPS or SSH remote. Leave blank for
          no repository.
        </small>
      )}
      {repository === undefined && (
        <ErrorText error="Enter a valid GitHub or GitLab remote URL." />
      )}
      {repository && (
        <>
          <small>
            This selection belongs to the project. Triage uses ticket text only.
          </small>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              perform(async () => {
                setVerified(null);
                const result = await api.testRepository(repository);
                setVerified({
                  remote,
                  repositoryId: repository.repositoryId,
                  branch: result.defaultBranch,
                });
              })
            }
          >
            {repository.repositoryId
              ? "Test repository access"
              : "Check public repository"}
          </button>
          {verified?.remote === remote &&
            verified.repositoryId === repository.repositoryId && (
              <p className="success">
                {repository.repositoryId
                  ? "Repository access verified"
                  : "Public metadata verified"}{" "}
                · {verified.branch}
              </p>
            )}
          <ErrorText error={error} />
        </>
      )}
    </>
  );
}

function FactoryEditor({ factory, save, count }) {
  const [draft, setDraft] = useState(() => ({
    id: factory?.id ?? crypto.randomUUID(),
    revision: factory?.revision,
    name: factory?.name ?? "",
    reviewAll: !!factory?.reviewAll,
  }));
  const change = (patch) => setDraft({ ...draft, ...patch });
  const { busy, error, perform } = useAction();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        perform(async () => {
          await api.deploy(draft);
          await save(draft.id, "factory");
        });
      }}
    >
      <p>
        Define one delivery workflow for feature requests, fixes and releases.
        Projects provide their own ticket sources and repositories.
      </p>
      <label>
        Factory name
        <input
          required
          maxLength={70}
          placeholder="Software delivery"
          value={draft.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <h3>
        <ShieldCheck />
        Triage policy
      </h3>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.reviewAll}
          onChange={(e) => change({ reviewAll: e.target.checked })}
        />
        Require human review for every ticket
      </label>
      <p>
        Incomplete requests pause for context. Sensitive changes always require
        a decision. Accepted tickets stop at triage.
      </p>

      {factory && (
        <p>
          New runs in {count} assigned {count === 1 ? "project" : "projects"}{" "}
          will use this revision. Existing runs keep their original revision.
        </p>
      )}
      <ErrorText error={error} />
      <button className="primary" disabled={busy}>
        <GitBranch />
        {busy
          ? "Working…"
          : factory
            ? "Commit and redeploy"
            : "Commit and deploy"}
      </button>
    </form>
  );
}

function ProjectEditor({
  project,
  factories,
  selected,
  session,
  save,
  legacyRepository,
}) {
  const [draft, setDraft] = useState(() =>
    project
      ? { ...project }
      : {
          id: crypto.randomUUID(),
          name: "",
          description: "",
          factory: selected.id,
          mode: "sandbox",
          intakeProvider: defaultIntake,
          teamKey: "",
          triggers: ["issue_created"],
          label: "",
        },
  );
  const [tested, setTested] = useState(null);
  const {
    remote,
    repository,
    change: setRemote,
  } = useRepository(draft.repository);
  const { busy, error, perform } = useAction();
  const change = (patch) => {
    setDraft({ ...draft, ...patch });
    setTested(null);
  };
  const live = draft.mode === "live";
  const provider = draft.intakeProvider ?? defaultIntake;
  const intake = intakes[provider];
  const sameSource =
    project?.mode === "live" &&
    (project.intakeProvider ?? defaultIntake) === provider &&
    project.teamKey === draft.teamKey.trim();
  const path = (session.hookBase || "") + hookPath(draft);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (repository === undefined) return;
        perform(async () => {
          await api.saveProject({ ...draft, repository });
          await save(draft.id);
        });
      }}
    >
      <label>
        Project name
        <input
          required
          maxLength={100}
          placeholder="Reporting service"
          value={draft.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <label>
        Description
        <textarea
          rows={2}
          maxLength={500}
          value={draft.description ?? ""}
          onChange={(e) => change({ description: e.target.value })}
        />
      </label>
      <label>
        Assigned factory
        <select
          required
          value={draft.factory}
          onChange={(e) => change({ factory: e.target.value })}
        >
          {factories.map((f) => (
            <option value={f.id} key={f.id}>
              {f.name} · {f.revision.slice(0, 7)}
            </option>
          ))}
        </select>
      </label>
      <small>
        {project && draft.factory !== project.factory
          ? "This change applies to new events. Earlier runs and queued events keep their original factory and revision."
          : "New runs use this factory’s active revision."}
      </small>
      {!session.demo && (
        <>
          <h3>
            <GitBranch />
            Source repository
          </h3>
          {legacyRepository && !remote && (
            <button
              type="button"
              onClick={() =>
                setRemote(
                  formatRepositoryRemote(legacyRepository),
                  legacyRepository.repositoryId,
                )
              }
            >
              Use previous organisation selection · {legacyRepository.owner}/
              {legacyRepository.name}
            </button>
          )}
          <RepositoryFields
            remote={remote}
            repository={repository}
            change={(value, id) => {
              setRemote(value, id);
              setTested(null);
            }}
          />
        </>
      )}
      <h3>
        <Waypoints />
        Ticket intake
      </h3>
      <label>
        Intake provider
        <select
          value={provider}
          onChange={(e) =>
            change({
              intakeProvider: e.target.value,
              teamKey: "",
              key: "",
              secret: "",
              label: "",
              triggers: ["issue_created"],
            })
          }
        >
          {Object.entries(intakes).map(([id, info]) => (
            <option key={id} value={id}>
              {info.name}
            </option>
          ))}
        </select>
      </label>
      {!session.demo && (
        <div className="toggle">
          {["live", "sandbox"].map((mode) => (
            <button
              type="button"
              className={draft.mode === mode ? "chosen" : ""}
              key={mode}
              onClick={() => change({ mode, key: "", secret: "" })}
            >
              {mode === "live" ? "Live connection" : "Sandbox"}
            </button>
          ))}
        </div>
      )}
      {!live && (
        <p>
          Sandbox projects use simulated events. No intake credentials are
          needed.
        </p>
      )}
      <label>
        {intake.scopeLabel}
        <input
          required
          maxLength={intake.maxLength}
          placeholder={intake.placeholder}
          value={draft.teamKey}
          onChange={(e) =>
            change({
              teamKey: intake.requiresKey
                ? e.target.value.toUpperCase()
                : e.target.value,
            })
          }
        />
      </label>
      {live && (
        <>
          <small>Each live ticket source can belong to only one project.</small>
          {intake.requiresKey && (
            <>
              <small>For an issue like ENG-123, the team key is ENG.</small>
              <label>
                Linear API key
                <input
                  value={draft.key || ""}
                  onChange={(e) => change({ key: e.target.value })}
                  type="password"
                  autoComplete="new-password"
                  required={!sameSource}
                  placeholder={
                    sameSource
                      ? "Saved · enter to replace"
                      : "Personal API key with read access"
                  }
                />
              </label>
              <CredentialHelp
                title="How do I get a Linear API key?"
                href="https://linear.app/settings/account/security"
                link="Open Linear account settings"
              >
                <li>
                  In the correct Linear workspace, go to{" "}
                  <strong>Settings → Account → Security &amp; Access</strong>{" "}
                  and find the API section.
                </li>
                <li>
                  Create a personal API key named <strong>Spinning Cogs</strong>
                  . Grant <strong>Read</strong> only and limit access to this
                  team. If creation is disabled, ask a workspace admin about
                  member API keys.
                </li>
                <li>
                  Paste the key above. Choose your triggers and select{" "}
                  <strong>Test Linear access</strong> to check the workspace and
                  team.
                </li>
              </CredentialHelp>
            </>
          )}
          <p>
            {session.hookBase
              ? "Use this public HTTPS URL for the webhook."
              : "Forward this path through a public HTTPS endpoint."}
          </p>
          <code className="endpoint">{path}</code>
          <label>
            Webhook signing secret
            <input
              type="password"
              value={draft.secret || ""}
              onChange={(e) => change({ secret: e.target.value })}
              autoComplete="new-password"
              required={!sameSource}
              placeholder={
                sameSource
                  ? "Saved · enter to replace"
                  : "Use a unique secret of at least 16 characters"
              }
            />
          </label>
          {provider === "linear" ? (
            <CredentialHelp
              title="Where do I find the signing secret?"
              href="https://linear.app/settings/api"
              link="Open Linear webhook settings"
            >
              <li>
                A Linear workspace admin can open{" "}
                <strong>Settings → Administration → API</strong> and select{" "}
                <strong>New webhook</strong> or open this project’s existing
                webhook.
              </li>
              <li>
                Use the full public HTTPS URL for the path above. Select this
                team and subscribe to <strong>Issues</strong> and{" "}
                <strong>Comments</strong>.
              </li>
              <li>
                Copy the webhook’s own signing secret into the field above. Save
                the project and trigger an event in Linear. Check{" "}
                <strong>Connection → Last verified webhook</strong> for
                delivery.
              </li>
            </CredentialHelp>
          ) : (
            <p>
              In GitHub repository settings, add a webhook for Issues with
              application/json, the URL above and the same signing secret. Check
              Connection for the first delivery.
            </p>
          )}
          <small>
            Secrets are encrypted on the server and excluded from Git.
          </small>
        </>
      )}
      <h3>
        <Radio />
        Start a run when
      </h3>
      {Object.entries(triggerNames)
        .filter(([key]) => intake.triggers.includes(key))
        .map(([key, text]) => (
          <label className="check" key={key}>
            <input
              type="checkbox"
              checked={draft.triggers.includes(key)}
              onChange={(e) =>
                change({
                  triggers: e.target.checked
                    ? [...draft.triggers, key]
                    : draft.triggers.filter((t) => t !== key),
                })
              }
            />
            {text}
            {key === "comment_reply" ? " in a thread" : ""}
          </label>
        ))}
      {draft.triggers.includes("issue_labeled") && (
        <label>
          Exact label name
          <input
            required
            value={draft.label}
            onChange={(e) => change({ label: e.target.value })}
          />
        </label>
      )}
      {live && intake.requiresKey && (
        <button
          type="button"
          disabled={busy || repository === undefined}
          onClick={() =>
            perform(async () =>
              setTested(await api.testConnection({ ...draft, repository })),
            )
          }
        >
          <RotateCw />
          Test Linear access
        </button>
      )}
      {tested && (
        <p className="success">
          Read access verified for {tested.account} · {tested.workspace} /{" "}
          {tested.team}. Signing is verified on delivery.
        </p>
      )}
      <ErrorText error={error} />
      <button className="primary" disabled={busy || repository === undefined}>
        <FolderGit2 />
        {busy ? "Saving…" : project ? "Save project" : "Create project"}
      </button>
    </form>
  );
}
function Sample({ project, save, inference }) {
  const { busy, error, perform } = useAction();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        perform(async () => {
          await api.simulate({ ...data, id: project.id });
          await save();
        });
      }}
    >
      <p>
        This test starts at intake and saves a simulated ticket. It sends
        nothing to the intake provider.
        {inference?.enabled &&
          " The ticket will be sent to " + inference.model + " for triage."}
      </p>
      <label>
        Ticket title
        <input
          name="title"
          defaultValue="Add a CSV export to the activity log"
          maxLength={300}
          required
        />
      </label>
      <label>
        Request details
        <textarea
          rows={5}
          name="description"
          maxLength={5000}
          defaultValue="Let admins download the filtered activity log as a CSV with one row per event."
        />
      </label>
      <small>
        Leave details blank to request context, or mention billing to trigger
        sensitive scope review.
      </small>
      <ErrorText error={error} />
      <button className="primary" disabled={busy}>
        <Play />
        Start test run
      </button>
    </form>
  );
}
function Details({ run, refresh, inference, open }) {
  const { busy, error, perform } = useAction();
  const [note, setNote] = useState("");
  function decide(action) {
    perform(async () => {
      await api.decide({ id: run.id, action, note });
      setNote("");
      await refresh();
    });
  }
  return (
    <>
      <div className="row">
        <code>{run.identifier}</code>
        <Status value={run.status} />
      </div>
      <h2>{run.title}</h2>
      <p className="words">{run.description || "No description provided."}</p>
      {run.comment && <p className="words">Reply · {run.comment}</p>}
      <dl>
        {Object.entries({
          Run: "#" + run.id,
          Project: run.projectName + " · v" + run.version,
          Factory: run.factoryName,
          Repository: run.repository
            ? formatRepositoryRemote(run.repository)
            : "None",
          Source:
            (run.sample ? "Simulation" : intakeName(run)) +
            " · " +
            triggerNames[run.event],
          Revision: (
            <button onClick={() => open("Factory code", run.revision)}>
              <GitCommitHorizontal />
              {run.revision.slice(0, 9)}
            </button>
          ),
          Category: run.category || "Pending",
          "Affected areas": run.surfaces?.join(", ") || "Unclassified",
          Risk: run.risk || "Pending",
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {run.assessment && (
        <section className="inference-result">
          <div className="row">
            <BrainCircuit size={17} />
            <b>
              {run.assessment.failed
                ? "AI assessment failed"
                : "AI recommendation · " +
                  statusNames[run.assessment.recommendation]}
            </b>
          </div>
          <small>
            {run.assessment.provider} · {run.assessment.model}
            {run.assessment.thinkingLevel &&
              " · " + run.assessment.thinkingLevel + " thinking"}
            {run.assessment.tokens !== undefined &&
              " · " + run.assessment.tokens + " tokens"}
          </small>
          <p>{run.assessment.reason}</p>
          {run.assessment.questions.map((q, i) => (
            <p key={i}>
              <b>{i + 1}.</b> {q}
            </p>
          ))}
        </section>
      )}
      <div className="row">
        <button onClick={() => decide("benchmark")} disabled={busy}>
          <Flag fill={run.benchmark ? "currentColor" : "none"} />
          {run.benchmark ? "Remove benchmark flag" : "Flag for benchmarking"}
        </button>
        {inference?.enabled && !["intake", "triage"].includes(run.status) && (
          <button
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Send this ticket to " +
                    inference.model +
                    " and reopen triage? The previous decision stays in history.",
                )
              )
                decide("retriage");
            }}
          >
            <RotateCw />
            Rerun triage
          </button>
        )}
      </div>
      {["review", "context"].includes(run.status) && (
        <section className="decision">
          <strong>{statusNames[run.status]}</strong>
          {run.reason !== run.assessment?.reason && (
            <p>
              {run.reason?.replace(run.assessment?.reason || "", "").trim()}
            </p>
          )}
          <textarea
            aria-label="Rationale"
            placeholder="Add context or a decision rationale…"
            value={note}
            maxLength={5000}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="row">
            <button disabled={busy} onClick={() => decide("context")}>
              Add context
            </button>
            <button disabled={busy} onClick={() => decide("declined")}>
              Decline
            </button>
            {run.status === "review" && (
              <button
                disabled={busy}
                className="primary"
                onClick={() => decide("accepted")}
              >
                Accept
              </button>
            )}
          </div>
        </section>
      )}
      <ErrorText error={error} />
      <h3>
        <Clock3 />
        Run history
      </h3>
      <ol>
        {run.history.map((item, i) => (
          <li key={i}>
            <b>{item.title}</b>
            <small>{date(item.at)}</small>
            <p className="words">{item.detail}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
function Files({ revision }) {
  const [files, set] = useState({});
  useEffect(() => {
    api
      .deployment(revision)
      .then(set)
      .catch((e) => set({ Error: e.message }));
  }, [revision]);
  return (
    <>
      <code>{revision}</code>
      {Object.entries(files).map(([name, content]) => (
        <div key={name}>
          <h3>
            <FileCode2 />
            {name}
          </h3>
          <pre>{content}</pre>
        </div>
      ))}
    </>
  );
}
function Drawer({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
const filters = [
  ["All runs", Layers, "all", Object.keys(statusNames)],
  ["In progress", Activity, "triage", ["intake", "triage"]],
  ["Needs input", CircleAlert, "review", ["context", "review"]],
  ["Completed", CheckCircle2, "accepted", ["accepted", "declined"]],
];
function Metrics({ runs, filter, setFilter }) {
  return (
    <div className="metrics">
      {filters.map(([label, Icon, tone, states], i) => {
        const subset = runs.filter((r) => states.includes(r.status));
        const buckets = Array(16).fill(0);
        subset.forEach((r) => {
          const ix = 15 - Math.floor((Date.now() - r.created) / 240000);
          if (ix >= 0 && ix < 16) buckets[ix]++;
        });
        const peak = Math.max(3, ...buckets);
        return (
          <button
            key={label}
            onClick={() => setFilter(i)}
            className={filter === i ? "selected" : ""}
          >
            <span className={"icon " + tone}>
              <Icon />
            </span>
            <span>{label}</span>
            <strong>{subset.length}</strong>
            <span
              className={"spark " + tone}
              title="Run starts by current status · last 64 minutes"
            >
              {buckets.map((n, k) => (
                <i
                  key={k}
                  style={{
                    height: 3 + (n / peak) * 30 + "px",
                    opacity: n ? 1 : 0.18,
                  }}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
function RunInfo({ run }) {
  return (
    <>
      <Status value={run.status} />
      <span className="trigger">
        {run.sample ? <Boxes size={14} /> : <IntakeIcon item={run} />}
        {triggerNames[run.event]}
      </span>
      <time title={date(run.created)}>{ago(run.created)}</time>
      <ChevronRight />
    </>
  );
}
function RunRow({ run, open, nested = false }) {
  return (
    <button
      className="trow ticket"
      onClick={() => open("Ticket details", run.id)}
    >
      <span className="issue">
        <code>{nested ? "Run #" + run.id : run.identifier}</code>
        <b>{run.title}</b>
        {run.benchmark && <Flag size={13} fill="currentColor" />}
      </span>
      <RunInfo run={run} />
    </button>
  );
}
function TicketGroup({ runs, open }) {
  const latest = runs[0];
  return (
    <details className="ticket-group">
      <summary className="trow ticket">
        <span className="issue">
          <span className="ticket-ref">
            <code>{latest.identifier}</code>
            <small>{runs.length === 1 ? "1 run" : runs.length + " runs"}</small>
          </span>
          <b>{latest.title}</b>
        </span>
        <RunInfo run={latest} />
      </summary>
      {runs.map((run) => (
        <RunRow key={run.id} run={run} open={open} nested />
      ))}
    </details>
  );
}
function Runs({ runs, open }) {
  const [filter, setFilter] = useState(0),
    [grouped, setGrouped] = useState(false),
    [query, setQuery] = useState(""),
    [event, setEvent] = useState("");
  const shown = runs.filter(
    (r) =>
      filters[filter][3].includes(r.status) &&
      (!event || event === r.event) &&
      (r.identifier + " " + r.title)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups = grouped ? groupByTicket(shown) : null;
  return (
    <>
      <Metrics {...{ runs, filter, setFilter }} />
      <section className={grouped ? "panel grouped" : "panel"}>
        <div className="toolbar history-toolbar">
          <h2>
            Run history{" "}
            <span>
              {groups
                ? groups.size + (groups.size === 1 ? " ticket" : " tickets")
                : shown.length}
            </span>
          </h2>
          <button
            className="group-toggle"
            aria-pressed={grouped}
            onClick={() => setGrouped(!grouped)}
          >
            <ListTree />
            Group by ticket
          </button>
          <div className="search">
            <Search />
            <input
              placeholder="Search tickets"
              aria-label="Search tickets"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <label className="select">
            <ListFilter />
            <select
              aria-label="Filter by trigger"
              value={event}
              onChange={(e) => setEvent(e.target.value)}
            >
              <option value="">All triggers</option>
              {Object.entries(triggerNames).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
        <div className="trow thead">
          <span>Ticket</span>
          <span>{grouped ? "Latest status" : "Status"}</span>
          <span>Trigger</span>
          <span>Started</span>
          <span />
        </div>
        {groups
          ? Array.from(groups, ([key, runs]) => (
              <TicketGroup key={key} runs={runs} open={open} />
            ))
          : shown.map((run) => <RunRow key={run.id} run={run} open={open} />)}
        {!shown.length && (
          <div className="empty">
            <Inbox />
            <h2>
              {runs.length
                ? "No matching tickets"
                : "Waiting for the first ticket"}
            </h2>
            <p>
              {runs.length
                ? "Try a different search or filter."
                : "Start a test run to follow a request through intake and triage."}
            </p>
          </div>
        )}
      </section>
    </>
  );
}
const deliveryStates = {
  queued: ["Queued", "intake"],
  processing: ["Processing", "triage"],
  retrying: ["Retry scheduled", "review"],
  failed: ["Failed", "declined"],
  created: ["Run created", "accepted"],
  ignored: ["Ignored", "neutral"],
  duplicate: ["Duplicate", "neutral"],
};

function Deliveries({ rows, open, refresh }) {
  const { busy, error, perform } = useAction();
  return (
    <section className="panel deliveries">
      <div className="toolbar">
        <h2>Webhook deliveries</h2>
        <small>Latest 20 and all unresolved failures</small>
      </div>
      <ErrorText error={error} />
      {!rows.length && <p>New verified deliveries will appear here.</p>}
      {rows.map((d) => {
        const [label, tone] = deliveryStates[d.status];
        return (
          <div className="delivery" key={d.id}>
            <span className={"badge " + tone}>{label}</span>
            <div>
              <strong>
                {triggerNames[d.event] || d.reason || "Webhook event"}
              </strong>
              {d.event && d.reason && <small>{d.reason}</small>}
              <small>
                {date(d.received)} · Revision {d.revision.slice(0, 9)}
                {d.attempts > 0 &&
                  " · " +
                    d.attempts +
                    (d.attempts === 1 ? " attempt" : " attempts")}
                {d.duplicates > 0 && " · Redelivered " + d.duplicates + "×"}
              </small>
              <small>Delivery {d.delivery}</small>
            </div>
            {d.run && (
              <button onClick={() => open("Ticket details", d.run)}>
                Run #{d.run}
                <ChevronRight />
              </button>
            )}
            {d.status === "failed" && (
              <button
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await api.retryDelivery({ id: d.id });
                    await refresh();
                  })
                }
              >
                <RotateCw />
                Retry delivery
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

const setupTitles = {
  organisation: "Organisation details",
  inference: "AI inference",
  review: "Review setup",
};
const setupSteps = Object.values(setupTitles);

function OrganisationSetup({ data, refresh, logout, error, start, exit }) {
  const { org, inference } = data;
  const first = start ?? data.requiredStep ?? "review";
  const [step, setStep] = useState(Object.keys(setupTitles).indexOf(first));
  const [configure, setConfigure] = useState(false);
  const action = useAction();
  const heading = useRef(null);
  useEffect(() => {
    heading.current.focus();
    window.scrollTo(0, 0);
  }, [step, configure]);
  async function next() {
    if (await refresh()) {
      setConfigure(false);
      setStep(step + 1);
    }
  }
  const choice = { inference: "saved" };
  async function confirmInference() {
    await api.confirmInference(choice);
    await next();
  }
  async function finish() {
    await api.completeSetup(choice);
    if (await refresh()) exit?.();
  }
  return (
    <main className="setup">
      <section className="setup-rail">
        <Brand />
        <div>
          <div className="eyebrow">Organisation setup</div>
          <ol aria-label="Setup progress">
            {setupSteps.map((title, i) => (
              <li key={title} aria-current={step === i ? "step" : undefined}>
                {i < step ? (
                  <CheckCircle2 aria-label="Saved" />
                ) : (
                  <span>{i + 1}</span>
                )}
                {title}
              </li>
            ))}
          </ol>
        </div>
        <Assembly />
      </section>
      <section className="setup-page">
        <header>
          {step > 0 && (
            <button
              onClick={() =>
                configure ? setConfigure(false) : setStep(step - 1)
              }
            >
              Back
            </button>
          )}
          {exit ? (
            <button onClick={exit}>Return to workspace</button>
          ) : (
            <button onClick={logout}>
              <LogOut /> Sign out
            </button>
          )}
        </header>
        <div className="setup-content">
          <small className="eyebrow">
            Step {step + 1} of {setupSteps.length}
          </small>
          <h1 tabIndex={-1} ref={heading}>
            {setupSteps[step]}
          </h1>
          <ErrorText error={error} />
          {step === 0 && (
            <>
              <p>
                Set up your organisation and shared AI connection. Each step is
                saved when you continue.
              </p>
              <Org org={org} save={next} setup />
            </>
          )}
          {step === 1 &&
            (configure || !inference?.enabled || inference.incomplete ? (
              <Inference current={inference} save={next} setup />
            ) : (
              <>
                <p>
                  All factories use {inference.model} for triage, including
                  simulated tickets.
                </p>
                <button
                  disabled={action.busy}
                  onClick={() => setConfigure(true)}
                >
                  <BrainCircuit />
                  Edit AI settings
                </button>
                <ErrorText error={action.error} />
                <button
                  className="primary"
                  disabled={action.busy}
                  onClick={() => action.perform(confirmInference)}
                >
                  Continue with AI <ArrowRight />
                </button>
              </>
            ))}
          {step === 2 && (
            <>
              <dl>
                <div>
                  <dt>Organisation</dt>
                  <dd>{org.name}</dd>
                </div>
                <div>
                  <dt>AI inference</dt>
                  <dd>{inference?.model || "Connection required"}</dd>
                </div>
              </dl>
              <p>Choose ticket intake when you create or edit each project.</p>
              <ErrorText error={action.error} />
              <button
                className="primary"
                disabled={action.busy}
                onClick={() => action.perform(finish)}
              >
                Finish setup <ArrowRight />
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function Workspace({ session, logout }) {
  const [data, set] = useState(),
    [active, select] = useState(),
    [tab, setTab] = useState("Runs"),
    [drawer, show] = useState(),
    [menu, menuOpen] = useState(false),
    [error, err] = useState("");
  const latest = useRef(0);
  async function refresh() {
    const seq = ++latest.current;
    try {
      const next = await api.state();
      if (seq === latest.current) {
        set(next);
        err("");
        return true;
      }
    } catch (e) {
      err(e.message);
      if (e.message === "Sign in again.") logout();
    }
  }
  const reviewing = drawer?.title === "Review setup";
  const settingUp = !session.demo && (!data?.org?.setupComplete || reviewing);
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (settingUp && data) return;
    const timer = setInterval(refresh, 1800);
    return () => clearInterval(timer);
  }, [settingUp, !!data]);
  const open = (title, value) => {
    menuOpen(false);
    if (["New factory", "New project"].includes(title) && data.requiredStep)
      show({ title: "Review setup", value: data.requiredStep });
    else show({ title, value });
  };
  const close = () => show(null);
  const go = (id, type = "project") => {
    select({ id, type });
    setTab(type === "factory" ? "Workflow" : "Runs");
    menuOpen(false);
  };
  const save = async (id, type) => {
    close();
    if (id) go(id, type);
    await refresh();
  };
  if (!data)
    return <div className="empty">{error || "Loading factories…"}</div>;
  const { org, factories, projects } = data;
  if (settingUp)
    return (
      <OrganisationSetup
        {...{ data, refresh, logout, error }}
        start={drawer?.value}
        exit={org?.setupComplete ? close : undefined}
      />
    );
  const project =
    active?.type === "factory"
      ? null
      : (projects.find((p) => p.id === active?.id) ?? projects[0]);
  const factory =
    factories.find((f) => f.id === (project?.factory ?? active?.id)) ??
    factories[0];
  const assigned = projects.filter((p) => p.factory === factory?.id);
  const runs = data.runs.filter((r) => r.project === project?.id);
  const deployments = data.deployments.filter((d) => d.factory === factory?.id);
  const tabs = project
    ? [
        ["Runs", Activity],
        ["Connection", Radio],
        ["Factory history", Clock3],
      ]
    : [
        ["Workflow", Waypoints],
        ["Projects", FolderGit2],
        ["Deployments", GitBranch],
      ];
  const page = tabs.some(([name]) => name === tab) ? tab : tabs[0][0];
  const details =
    drawer?.title === "Ticket details" &&
    runs.find((r) => r.id === drawer.value);
  return (
    <div className="workspace">
      {menu && <div className="shade" onClick={() => menuOpen(false)} />}
      <aside className={menu ? "visible" : ""}>
        <Brand />
        <button className="org" onClick={() => open("Organisation")}>
          <span>{org.name[0]}</span>
          <b>{org.name}</b>
          <Settings2 />
        </button>
        {factories.length > 0 && (
          <>
            <div className="navtitle">Projects</div>
            {projects.map((p) => (
              <button
                key={p.id}
                className={project?.id === p.id ? "active" : ""}
                onClick={() => go(p.id)}
              >
                <FolderGit2 />
                <b>{p.name}</b>
                {p.routingConflict && (
                  <CircleAlert aria-label="Intake conflict" />
                )}
              </button>
            ))}
            <button className="create" onClick={() => open("New project")}>
              <Plus />
              New project
            </button>
          </>
        )}
        <div className="navtitle">Factories</div>
        {factories.map((f) => (
          <button
            key={f.id}
            className={!project && factory.id === f.id ? "active" : ""}
            onClick={() => go(f.id, "factory")}
          >
            <Factory />
            <b>{f.name}</b>
          </button>
        ))}
        <button className="create" onClick={() => open("New factory")}>
          <Plus />
          New factory
        </button>
        <div className="spacer" />
        {session.demo && (
          <div className="demo">
            <Boxes /> Demo workspace <small>Sample data only</small>
          </div>
        )}
        {!session.demo && (
          <button onClick={() => open("AI inference")}>
            <BrainCircuit />
            AI inference
            {data.inference?.enabled && <span className="ai-enabled">On</span>}
          </button>
        )}
        <button onClick={() => open("Organisation")}>
          <Building2 />
          Organisation
        </button>
        <a
          href="https://github.com/warpdotdev/open-factory-spec"
          target="_blank"
          rel="noreferrer"
        >
          <BookOpen />
          Open Factory Spec
          <ArrowUpRight />
        </a>
        <div className="profile">
          <span>{session.email.slice(0, 2).toUpperCase()}</span>
          <div>
            <b>{session.email}</b>
            <small>Organisation admin</small>
          </div>
          <button title="Sign out" aria-label="Sign out" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="crumb">
          <button
            className="hamburger"
            onClick={() => menuOpen(true)}
            aria-label="Menu"
          >
            <Menu />
          </button>
          {project ? (
            <>
              <FolderGit2 /> Projects
            </>
          ) : (
            <>
              <Factory /> Factories
            </>
          )}{" "}
          <ChevronRight />
          <b>{project?.name ?? factory?.name ?? "Overview"}</b>
          <span className={"sync " + (error ? "offline" : "")}>
            <i />
            {error ? "Offline" : "Live updates"}
          </span>
        </header>
        <div className="content">
          <ErrorText error={error} />
          {!session.demo && data.requiredStep && (
            <div className="setup-notice" role="status">
              <CircleAlert />
              <div>
                <b>{setupTitles[data.requiredStep]} needs attention</b>
                <small>
                  {data.requiredStep === "inference"
                    ? "Connect AI to create factories and resume automatic triage. Until then, tickets require manual review."
                    : "Complete this step before creating another factory."}
                </small>
              </div>
              <button onClick={() => open("Review setup", data.requiredStep)}>
                Review setup <ChevronRight />
              </button>
            </div>
          )}
          {!factory ? (
            <div className="empty">
              <Factory />
              <h1>Create your first factory</h1>
              <p>
                Define a delivery workflow, then assign it to one or more
                software projects.
              </p>
              <button className="primary" onClick={() => open("New factory")}>
                <Plus />
                New factory
              </button>
            </div>
          ) : (
            <>
              {project?.routingConflict && (
                <div className="setup-notice" role="alert">
                  <CircleAlert />
                  <div>
                    <b>Conflicting ticket source</b>
                    <small>
                      Another project uses this live intake. Choose a different
                      source or switch one project to sandbox to resume
                      delivery.
                    </small>
                  </div>
                  <button onClick={() => open("Project settings")}>
                    Resolve conflict
                  </button>
                </div>
              )}
              <div className="heading">
                <div>
                  <h1>{project?.name ?? factory.name}</h1>
                  <div className="meta">
                    {project ? (
                      <>
                        <button
                          className="factory-link"
                          onClick={() => go(factory.id, "factory")}
                        >
                          <Factory />
                          {factory.name}
                        </button>
                        <GitCommitHorizontal />
                        <code>{factory.revision.slice(0, 7)}</code>
                        <span>·</span>
                        <IntakeIcon item={project} />
                        {project.teamKey}
                        <span className="mode">{project.mode}</span>
                      </>
                    ) : (
                      <>
                        <GitCommitHorizontal />
                        <code>{factory.revision.slice(0, 7)}</code>
                        <span>·</span>
                        {assigned.length} assigned{" "}
                        {assigned.length === 1 ? "project" : "projects"}
                      </>
                    )}
                  </div>
                </div>
                <div className="row">
                  {project ? (
                    <>
                      <button onClick={() => open("Project settings")}>
                        <Settings2 />
                        Project settings
                      </button>
                      <button
                        className="primary"
                        onClick={() => open("Test run")}
                      >
                        <Play fill="currentColor" />
                        Test run
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => open("Factory settings")}>
                        <Settings2 />
                        Factory settings
                      </button>
                      <button
                        className="primary"
                        onClick={() => open("New project")}
                      >
                        <Plus />
                        New project
                      </button>
                    </>
                  )}
                </div>
              </div>
              {project?.description && (
                <p className="words">{project.description}</p>
              )}
              <nav>
                {tabs.map(([title, Icon]) => (
                  <button
                    key={title}
                    className={page === title ? "current" : ""}
                    onClick={() => setTab(title)}
                  >
                    <Icon />
                    {title}
                  </button>
                ))}
              </nav>
              {page === "Runs" && <Runs key={project.id} {...{ runs, open }} />}
              {page === "Workflow" && (
                <Workflow
                  factory={factory}
                  open={open}
                  inference={data.inference}
                />
              )}
              {page === "Projects" && (
                <section className="panel">
                  <div className="toolbar">
                    <h2>Assigned projects</h2>
                  </div>
                  {assigned.length === 0 && (
                    <div className="connection">
                      <p>
                        Create a project here or assign an existing project in
                        its settings.
                      </p>
                    </div>
                  )}
                  {assigned.map((p) => (
                    <button
                      key={p.id}
                      className="deployment"
                      onClick={() => go(p.id)}
                    >
                      <FolderGit2 />
                      {p.name}
                      <span className="mode">{p.mode}</span>
                      <ChevronRight />
                    </button>
                  ))}
                </section>
              )}
              {page === "Factory history" && (
                <section className="panel">
                  <div className="toolbar">
                    <h2>Project versions</h2>
                    <small>Each save records the assigned factory</small>
                  </div>
                  {data.assignments
                    .filter((a) => a.project === project.id)
                    .sort((a, b) => b.version - a.version)
                    .map((a) => (
                      <button
                        key={a.version}
                        className="deployment"
                        onClick={() => go(a.factory, "factory")}
                      >
                        <Factory />
                        <code>v{a.version}</code>
                        {factories.find((f) => f.id === a.factory)?.name ??
                          a.factory}
                        {a.version === project.version && (
                          <span className="badge accepted">Current</span>
                        )}
                        <time>{date(a.created)}</time>
                        <ChevronRight />
                      </button>
                    ))}
                </section>
              )}
              {page === "Deployments" && (
                <section className="panel">
                  <div className="toolbar">
                    <h2>Deployments</h2>
                    <small>Open Factory Spec v0.2.0</small>
                  </div>
                  {deployments.map((d) => (
                    <button
                      key={d.revision}
                      className="deployment"
                      onClick={() => open("Factory code", d.revision)}
                    >
                      <GitCommitHorizontal />
                      <code>{d.revision.slice(0, 9)}</code>
                      {d.revision === factory.revision && (
                        <span className="badge accepted">Active</span>
                      )}
                      <time>{date(d.created)}</time>
                      <ChevronRight />
                    </button>
                  ))}
                </section>
              )}
              {page === "Connection" && (
                <>
                  <section className="panel connection">
                    <h2>{intakeName(project)} intake</h2>
                    <p>
                      {project.mode === "live"
                        ? [
                            project.workspace,
                            project.team || project.teamKey,
                            project.account,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : "Simulated events only. Switch to live intake to receive signed webhooks."}
                    </p>
                    <p>
                      Triggers ·{" "}
                      {project.triggers
                        .map(
                          (t) =>
                            triggerNames[t] +
                            (t === "issue_labeled"
                              ? " (" + project.label + ")"
                              : ""),
                        )
                        .join(", ")}
                    </p>
                    {project.mode === "live" && (
                      <>
                        <code className="endpoint">
                          {session.hookBase}
                          {hookPath(project)}
                        </code>
                        <p>
                          Last verified webhook ·{" "}
                          {project.received
                            ? date(project.received)
                            : "Waiting for delivery"}
                        </p>
                      </>
                    )}
                    {project.repository && (
                      <p>
                        Code host ·{" "}
                        {codeHosts[project.repository.codeForge].name} ·{" "}
                        {project.repository.owner}/{project.repository.name}
                      </p>
                    )}
                    <button onClick={() => open("Project settings")}>
                      <Settings2 />
                      Manage connection
                    </button>
                  </section>
                  {data.deliveries.some((d) => d.project === project.id) && (
                    <Deliveries
                      key={project.id}
                      rows={data.deliveries.filter(
                        (d) => d.project === project.id,
                      )}
                      open={open}
                      refresh={refresh}
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
      {drawer && (
        <Drawer title={drawer.title} close={close}>
          {drawer.title === "Organisation" && (
            <>
              <Org org={org} save={save} />
              {!session.demo && (
                <>
                  <h3>Repository accounts</h3>
                  <p>
                    Accounts are shared across the organisation. Choose the
                    source repository in each project's settings.
                  </p>
                  <RepositoryAccounts api={api} />
                  <h3>Organisation setup</h3>
                  <p>Review your organisation and AI settings.</p>
                  <button onClick={() => open("Review setup", "organisation")}>
                    <Settings2 /> Review setup
                  </button>
                </>
              )}
            </>
          )}
          {drawer.title === "AI inference" && (
            <Inference current={data.inference} save={save} />
          )}
          {["New factory", "Factory settings"].includes(drawer.title) && (
            <FactoryEditor
              factory={drawer.title === "New factory" ? null : factory}
              save={save}
              count={assigned.length}
            />
          )}
          {["New project", "Project settings"].includes(drawer.title) && (
            <ProjectEditor
              project={drawer.title === "New project" ? null : project}
              legacyRepository={data.legacyRepository}
              selected={factory}
              {...{ factories, session, save }}
            />
          )}
          {drawer.title === "Test run" && (
            <Sample
              project={project}
              save={() => save(project.id)}
              inference={data.inference}
            />
          )}
          {details && (
            <Details
              run={details}
              open={open}
              refresh={refresh}
              inference={data.inference}
            />
          )}
          {drawer.title === "Factory code" && <Files revision={drawer.value} />}
        </Drawer>
      )}
    </div>
  );
}
function App() {
  const [session, set] = useState(),
    [error, err] = useState("");
  async function refresh() {
    set(await api.session());
  }
  useEffect(() => {
    refresh().catch((e) => err(e.message));
  }, []);
  if (!session) return <div className="empty">{error || "Loading…"}</div>;
  return session.email ? (
    <Workspace
      session={session}
      logout={async () => {
        await api.logout({});
        await refresh();
      }}
    />
  ) : (
    <Login {...{ session, refresh }} />
  );
}
if (import.meta.env.DEV) document.title = "[DEV] " + document.title;
createRoot(document.querySelector("#root")).render(<App />);

function Workflow({ factory, open, inference }) {
  const steps = [
    [
      Radio,
      "Project triggers",
      "Receive a ticket from an assigned project",
      "Each project selects its own intake, filters and repository. Live connections verify signatures, check the source and ignore duplicate events.",
    ],
    [
      Inbox,
      "Intake",
      "Save the request and start a run",
      "Pin the ticket to deployment " +
        factory.revision.slice(0, 8) +
        ". Keep each decision in the run history.",
    ],
    [
      Activity,
      "Triage",
      "Check scope, context and risk",
      inference?.enabled
        ? "Assess the request with " +
          inference.model +
          ". Factory review rules still apply. Inference failures require human review."
        : "Use the title and request details to identify affected areas and sensitive changes.",
    ],
  ];
  return (
    <section className="panel workflow">
      <div className="toolbar">
        <h2>Active workflow</h2>
        <button onClick={() => open("Factory code", factory.revision)}>
          <FileCode2 />
          View code
        </button>
      </div>
      <div className="flow">
        {steps.map(([Icon, label, title, description]) => (
          <div className="step" key={label}>
            <span className="icon all">
              <Icon size={19} />
            </span>
            <div>
              <small>{label}</small>
              <b>{title}</b>
              <p>{description}</p>
            </div>
          </div>
        ))}
        <div className="routes">
          <div>
            <Status value="context" />
            <p>
              The request needs more detail. Add context to repeat triage or
              decline with a reason.
            </p>
          </div>
          <div>
            <Status value="review" />
            <p>
              {factory.reviewAll
                ? "Every complete request"
                : "Sensitive requests"}{" "}
              must go to the admin. Accept, decline or add context to repeat
              triage.
            </p>
          </div>
          <div>
            <Status value="accepted" />
            <p>
              {factory.reviewAll
                ? "Requires explicit approval."
                : "Standard requests with enough detail pass automatically."}{" "}
              Accepted and declined runs stop here.
            </p>
          </div>
        </div>
        <small>
          Flag a ticket for future benchmarking from its history. Planning and
          delivery are disabled.
        </small>
      </div>
    </section>
  );
}
