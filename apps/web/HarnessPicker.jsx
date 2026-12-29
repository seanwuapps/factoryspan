import React, { useEffect, useId, useState } from "react";
import { RotateCw } from "lucide-react";
import { nativeHarnesses } from "@cogs/contracts/providers";
import { selectModel } from "./harness-selection.js";

export function useHarnessCatalog(discover, active = true) {
  const [scan, setScan] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active) {
      setScan(null);
      return;
    }
    let cancelled = false;
    discover({}).then(
      (result) => {
        if (!cancelled) setScan(result);
      },
      (error) => {
        if (!cancelled) setScan({ error: error.message });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [discover, active, attempt]);
  return {
    loading: !scan,
    harnesses: scan?.harnesses ?? [],
    error: scan?.error,
    retry() {
      setScan(null);
      setAttempt((n) => n + 1);
    },
  };
}

const cliStatus = {
  ready: "Ready",
  "signed-out": "Sign-in required",
  unavailable: "Unavailable",
  incompatible: "Update required",
};

export function HarnessPicker({ catalog, selection, onChange }) {
  const group = useId();
  const { harnesses, error, loading, retry } = catalog;
  const { value, models, levels, valid } = selection;
  const { harness: selected, model, thinkingLevel } = value;
  const cli = harnesses.find((item) => item.id === selected);
  if (loading)
    return <p role="status">Checking installed CLIs, sign-ins and models…</p>;
  return (
    <>
      <div
        className="harness-picker"
        role="radiogroup"
        aria-label="CLI harness"
      >
        <div className="harness-header">
          <b>CLI harness</b>
          <button
            type="button"
            onClick={() => {
              if (selected) onChange(value);
              retry();
            }}
          >
            <RotateCw /> Check again
          </button>
        </div>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {!error && !harnesses.length && (
          <p role="status">No supported CLI found on the backend.</p>
        )}
        {selected && !error && !harnesses.some((h) => h.id === selected) && (
          <p role="alert">
            {nativeHarnesses[selected]?.name} is missing. Choose another CLI or
            restore the installation.
          </p>
        )}
        {harnesses.map((item) => {
          const { id, status } = item;
          return (
            <label key={id} className="harness-option">
              <input
                type="radio"
                name={group}
                checked={selected === id}
                disabled={status !== "ready" || !item.models?.length}
                onChange={() => onChange(selectModel(item))}
              />
              <span>{nativeHarnesses[id].name}</span>
              <span className={status === "ready" ? "ready" : ""}>
                {cliStatus[status]}
              </span>
            </label>
          );
        })}
        {harnesses.some(
          (h) =>
            h.status === "signed-out" &&
            nativeHarnesses[h.id].family === "codex",
        ) && (
          <small>
            Sign in with ChatGPT as the backend user. For bundled Codex, run{" "}
            <code>pnpm --filter @cogs/connectors exec codex login --device-auth</code>.
          </small>
        )}
        {harnesses.some(
          (h) =>
            h.status === "signed-out" &&
            nativeHarnesses[h.id].family === "claude",
        ) && (
          <small>
            Run <code>claude auth login</code> with a Claude subscription as the
            backend user.
          </small>
        )}
        {!selected && model && !error && (
          <p role="alert">
            The saved CLI is missing. Restore it or select another CLI.
          </p>
        )}
      </div>
      {models.length > 0 && (
        <>
          <label>
            Model
            <select
              value={model}
              onChange={(event) =>
                onChange(selectModel(cli, event.target.value))
              }
            >
              {!models.some((item) => item.id === model) && (
                <option value={model} disabled>
                  {model || "Select a model"} · Unavailable
                </option>
              )}
              {models.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name.toLowerCase().replaceAll(" ", "-") === id
                    ? name
                    : name + " (" + id + ")"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Thinking level
            <select
              value={thinkingLevel ?? ""}
              disabled={!levels.length && !thinkingLevel}
              onChange={(event) =>
                onChange({
                  ...value,
                  thinkingLevel: event.target.value || undefined,
                })
              }
            >
              <option value="">CLI default</option>
              {thinkingLevel && !levels.includes(thinkingLevel) && (
                <option value={thinkingLevel} disabled>
                  {thinkingLevel} · Unavailable
                </option>
              )}
              {levels.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
          {!valid ? (
            <small role="alert">
              This selection is no longer available. Choose an available model
              and thinking level.
            </small>
          ) : (
            !levels.length && (
              <small>
                This model does not offer adjustable thinking levels.
              </small>
            )
          )}
        </>
      )}
    </>
  );
}
