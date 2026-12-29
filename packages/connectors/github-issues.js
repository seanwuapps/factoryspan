import { createHash } from "node:crypto";
import { intakes } from "@cogs/contracts/providers";
import { check } from "./errors.js";
import { signedJson } from "./signed-json.js";
import { repositoryAdapter } from "./repositories.js";

export const githubIssues = {
  route: ({ teamKey }) => teamKey.toLowerCase(),
  scope(value) {
    const [owner, name, ...extra] = value.split("/");
    check(
      !extra.length && owner && name,
      "Use owner/repository for GitHub Issues.",
    );
    repositoryAdapter({ codeForge: "github", owner, name });
    return value;
  },
  connect() {
    return {};
  },
  receive(raw, headers, secret, config) {
    const signature = headers.get(intakes.github.signatureHeader);
    check(signature?.startsWith("sha256="), "Invalid signature", 401);
    const payload = signedJson(raw, signature.slice(7), secret);
    const repository = payload.repository?.full_name;
    if (
      typeof repository !== "string" ||
      repository.toLowerCase() !== config.teamKey.toLowerCase()
    )
      return { sameWorkspace: false, reason: "Different repository" };
    const { issue, action, label } = payload;
    const event =
      action === "opened"
        ? "issue_created"
        : action === "labeled"
          ? "issue_labeled"
          : undefined;
    if (
      headers.get(intakes.github.eventHeader) !== "issues" ||
      !event ||
      !config.triggers.includes(event) ||
      issue?.pull_request
    )
      return { sameWorkspace: true, reason: "No enabled trigger" };
    if (event === "issue_labeled" && label?.name !== config.label)
      return {
        sameWorkspace: true,
        event,
        reason: "Selected label was not added",
      };
    check(
      Number.isSafeInteger(issue?.id) &&
        Number.isSafeInteger(issue.number) &&
        typeof issue.title === "string" &&
        issue.title.trim() &&
        (issue.body == null || typeof issue.body === "string"),
      "Invalid GitHub issue",
    );
    // Delivery headers aren't signed. Bind retries to signed content even
    // when a relay rewrites the delivery ID. Relabels are distinct events.
    const source = String(issue.id);
    const eventId =
      event +
      "/" +
      source +
      "/" +
      (event === "issue_labeled"
        ? createHash("sha256").update(raw).digest("hex")
        : "");
    return {
      sameWorkspace: true,
      event,
      request: {
        event,
        eventId,
        source,
        identifier: repository + "#" + issue.number,
        title: issue.title,
        description: issue.body ?? "",
        comment: "",
      },
    };
  },
  resolve(request) {
    return { request };
  },
};
