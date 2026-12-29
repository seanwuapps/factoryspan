import React, { useEffect, useRef, useState } from "react";
import { Terminal, CheckCircle2, CircleX } from "lucide-react";
import { nativeHarnesses, inferenceProviders } from "@cogs/contracts/providers";

const stages = {
  "account/read": "Signed in to ChatGPT",
  "model/list": "Model and thinking level verified",
  "thread/start": "Isolated thread ready",
  "turn/start": "Prompt submitted",
  "item/agentMessage/delta": "Receiving model output",
  "turn/completed": "Turn completed",
  "auth status": "Signed in to Claude Code",
  initialize: "Model list received",
  "--print": "Prompt submitted",
  result: "Model response received",
  request: "Sending prompt to provider",
};

export function useConnectionTest(stream) {
  const [test, setTest] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run(input) {
    const controller = new AbortController();
    request.current = controller;
    setTest({ started: Date.now(), stages: [] });
    try {
      for await (const event of stream(input, controller.signal)) {
        if (event.type === "prompt")
          setTest((prev) => ({ ...prev, prompt: event.text }));
        else if (event.type === "progress")
          setTest((prev) => ({
            ...prev,
            stages: [...prev.stages, event.stage],
          }));
        else if (event.type === "error") throw Error(event.message);
        else if (event.type === "result") {
          setTest((prev) => ({ ...prev, result: event, finished: Date.now() }));
          return;
        }
      }
      throw Error("The connection closed before the test finished.");
    } catch (error) {
      if (!controller.signal.aborted)
        setTest((prev) => ({
          ...prev,
          error: error.message,
          finished: Date.now(),
        }));
    } finally {
      request.current = null;
    }
  }
  return { test, run, clear: () => setTest(null) };
}

export function ConnectionTest({ test, input }) {
  const { started, finished, prompt, result, error } = test;
  const [now, setNow] = useState(started);
  const panel = useRef(null);
  const cli = nativeHarnesses[input.harness];
  useEffect(() => {
    if (finished) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [finished]);
  useEffect(() => {
    panel.current.scrollIntoView({ block: "nearest" });
  }, [started, finished, prompt]);

  return (
    <section
      ref={panel}
      className="connection-test"
      aria-label="Connection test"
    >
      <div className="row test-heading">
        <Terminal size={16} />
        <b>{cli ? "CLI output" : "Provider output"}</b>
        <span>
          {finished
            ? ((finished - started) / 1000).toFixed(1)
            : Math.floor((now - started) / 1000)}
          s
        </span>
      </div>
      <div role="log" aria-label="Test progress">
        <b>
          {cli?.name ?? inferenceProviders[input.provider].name} · {input.model}
          {input.thinkingLevel && " · " + input.thinkingLevel}
        </b>
        {prompt && (
          <pre>
            <span>&gt; {prompt}</span>
            {result && "\n" + result.output}
          </pre>
        )}
        {!finished && (
          <div className="test-wait">
            {test.stages.length
              ? stages[test.stages.at(-1)] + "…"
              : "Connecting…"}
          </div>
        )}
        {result && (
          <div className="row test-ok">
            <CheckCircle2 size={16} /> Connected
            {result.tokens != null && " · " + result.tokens + " tokens"}
          </div>
        )}
        {error && (
          <div role="alert" className="row test-failed">
            <CircleX size={16} />
            {error}
          </div>
        )}
      </div>
      {test.stages.length > 0 && (
        <details className="test-events">
          <summary>{cli ? "CLI events" : "Request details"}</summary>
          {test.stages.map((stage) => (
            <div key={stage} className="test-event">
              <code>{stage}</code> {stages[stage]}
            </div>
          ))}
        </details>
      )}
      <div className="test-note">
        No ticket or repository data sent. Settings unchanged.
      </div>
    </section>
  );
}
