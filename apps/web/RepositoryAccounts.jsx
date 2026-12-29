import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, GitBranch, RotateCw } from "lucide-react";
import { codeHosts } from "@cogs/contracts/providers";
import { formatRepositoryRemote } from "./repository-remote.js";

export function RepositoryAccounts({ api, repository, change, resetTest }) {
  const selecting = !!change;
  const [accounts, setAccounts] = useState([]);
  const [host, setHost] = useState(
    repository?.repositoryId && repository.codeForge,
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState();
  const [notice, setNotice] = useState("");
  const latest = useRef(0);
  const active = accounts.find((a) => a.codeForge === host);
  const title = codeHosts[host]?.name;
  const refreshAccounts = () => api.repositoryAccounts().then(setAccounts);

  useEffect(() => {
    refreshAccounts().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!pending) return;
    const channel = new BroadcastChannel("cogs-repository");
    channel.onmessage = ({ data }) => {
      if (data?.state !== pending.state || data.codeForge !== pending.codeForge)
        return;
      setPending(null);
      if (!data.ok) return setError(data.error);
      resetTest?.(null);
      setHost(data.codeForge);
      refreshAccounts().catch((e) => setError(e.message));
    };
    const expiry = setTimeout(() => {
      setPending(null);
      setError("Authorization timed out. Connect again.");
    }, 600000);
    return () => {
      channel.close();
      clearTimeout(expiry);
    };
  }, [pending]);

  async function load(cursor) {
    const id = ++latest.current;
    setError("");
    if (!cursor) setPage(undefined);
    setBusy(true);
    try {
      const result = await api.listRepositories({ codeForge: host, cursor });
      if (id === latest.current)
        setPage((last) => ({
          ...result,
          repositories: cursor
            ? [...last.repositories, ...result.repositories]
            : result.repositories,
        }));
    } catch (e) {
      if (id === latest.current) setError(e.message);
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }
  useEffect(() => {
    setPage(undefined);
    if (selecting && active?.configured && active.account) load();
    return () => {
      latest.current++;
    };
  }, [active, selecting]);

  async function connect(codeForge) {
    const popup = window.open("", "_blank", "popup,width=720,height=780");
    if (!popup) return setError("Allow pop-ups for this site and try again.");
    popup.opener = null;
    setBusy(true);
    setError("");
    try {
      const { url } = await api.startRepositoryAuth({ codeForge });
      setPending({ codeForge, state: new URL(url).searchParams.get("state") });
      popup.location.replace(url);
    } catch (e) {
      popup.close();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function disconnect() {
    if (
      !confirm(
        "Disconnect " +
          title +
          " for the whole organisation? Existing selections will require reconnection or removal.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const { revoked } = await api.disconnectRepository({ codeForge: host });
      resetTest?.(null);
      setNotice(
        revoked
          ? "Account disconnected."
          : "Credentials removed locally. Revoke access in your code host settings.",
      );
      await refreshAccounts();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="repository-accounts" aria-label="Repository accounts">
      <div className="row">
        {accounts.map(({ codeForge, account, configured }) => (
          <button
            key={codeForge}
            type="button"
            disabled={busy || !!pending}
            aria-pressed={host === codeForge}
            onClick={() => {
              setHost(codeForge);
              setError("");
              setNotice("");
              if (configured && !account) connect(codeForge);
            }}
          >
            <GitBranch /> {account ? "" : "Connect "}
            {codeHosts[codeForge].name}
          </button>
        ))}
      </div>
      {selecting && !active && accounts.length > 0 && (
        <small>
          Connect an account to choose a private repository, or use a public
          remote below.
        </small>
      )}
      {pending && (
        <div className="row" role="status">
          <small>Finish authorization in the new window.</small>
          <button type="button" onClick={() => setPending(null)}>
            Dismiss
          </button>
        </div>
      )}
      {active && !active.configured && (
        <small>
          To enable {title}, configure COGS_{host.toUpperCase()}_CLIENT_ID and
          COGS_{host.toUpperCase()}_CLIENT_SECRET
          {host === "github" && " plus COGS_GITHUB_APP_SLUG"} on the API server.
          See Repository access in the README.
        </small>
      )}
      {active?.account && (
        <div className="row">
          <strong>
            {title} · @{active.account}
          </strong>
          {active.configured && (
            <button
              type="button"
              disabled={busy || !!pending}
              onClick={() => connect(host)}
            >
              Reconnect
            </button>
          )}
          <button
            type="button"
            disabled={busy || !!pending}
            onClick={disconnect}
          >
            Disconnect
          </button>
        </div>
      )}
      {active?.installUrl && active.account && (
        <>
          <a href={active.installUrl} target="_blank" rel="noopener noreferrer">
            Install GitHub App or change access <ArrowUpRight />
          </a>
          <small>
            Grant the app access to selected repositories.
            {selecting && " Then refresh the list."}
          </small>
        </>
      )}
      {selecting && active?.account && active.configured && (
        <>
          <label>
            Authorized repository
            <select
              value={
                repository?.codeForge === host &&
                page?.repositories.some(
                  (item) => item.repositoryId === repository.repositoryId,
                )
                  ? String(repository.repositoryId)
                  : ""
              }
              disabled={busy || !page?.repositories.length}
              onChange={(e) => {
                const selected = page.repositories.find(
                  (item) => String(item.repositoryId) === e.target.value,
                );
                if (selected)
                  change(
                    formatRepositoryRemote(selected),
                    selected.repositoryId,
                  );
              }}
            >
              <option value="" disabled>
                {busy
                  ? "Loading repositories…"
                  : page?.repositories.length
                    ? "Choose a repository"
                    : "No repositories available"}
              </option>
              {page?.repositories.map((item) => (
                <option key={item.repositoryId} value={item.repositoryId}>
                  {item.owner}/{item.name} ·{" "}
                  {item.private ? "Private" : "Public"}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => load()}>
              <RotateCw />
              Refresh
            </button>
            {page?.next && (
              <button
                type="button"
                disabled={busy}
                onClick={() => load(page.next)}
              >
                Load more
              </button>
            )}
          </div>
        </>
      )}
      {notice && <small role="status">{notice}</small>}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </section>
  );
}
