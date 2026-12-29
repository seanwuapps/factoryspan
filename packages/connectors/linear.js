import { intakes } from "@cogs/contracts/providers";
import { InputError, check } from "./errors.js";
import { signedJson } from "./signed-json.js";

export function verify(raw, signature, secret) {
  const payload = signedJson(raw, signature, secret);
  check(
    Number.isFinite(payload?.webhookTimestamp) &&
      Math.abs(Date.now() - payload.webhookTimestamp) <= 60000,
    "Expired event",
    401,
  );
  return payload;
}

export function linear(request = fetch) {
  async function query(key, query, variables = {}) {
    try {
      const response = await request("https://api.linear.app/graphql", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(3200),
        headers: { "Content-Type": "application/json", Authorization: key },
        body: JSON.stringify({ query, variables }),
      });
      if (!response.ok) throw Error();
      const { data, errors } = await response.json();
      if (errors?.length || !data) throw Error();
      return data;
    } catch {
      throw new InputError(
        "Linear request failed. Check the API key, read access and connectivity.",
        502,
      );
    }
  }
  return {
    async test(key, teamKey, label) {
      const { viewer, teams } = await query(
        key,
        "query Team($key:String!) { viewer { name organization { id name } } teams(filter:{key:{eq:$key}}) { nodes { id name key } } }",
        { key: teamKey },
      );
      const team = teams.nodes[0];
      check(team, "Team key not found or inaccessible.");
      let labelId;
      if (label) {
        const { issueLabels } = await query(
          key,
          "query Labels($name:String!) { issueLabels(filter:{name:{eq:$name}},first:100) { nodes { id team { id } } } }",
          { name: label },
        );
        const candidates = issueLabels.nodes.filter(
          (l) => !l.team || l.team.id === team.id,
        );
        check(
          candidates.length === 1,
          "Use a unique label name available to this team.",
        );
        labelId = candidates[0].id;
      }
      return {
        account: viewer.name,
        workspace: viewer.organization.name,
        organisationId: viewer.organization.id,
        team: team.name,
        teamId: team.id,
        labelId,
      };
    },
    async parent(key, id) {
      const { issue } = await query(
        key,
        "query Issue($id:String!){issue(id:$id){id identifier title description team{id}}}",
        { id },
      );
      check(issue?.id === id && issue.title, "Linear issue unavailable", 502);
      return issue;
    },
  };
}

// Keep only the fields required to finish intake. No network access here.
export function prepareDelivery(payload, c) {
  const { data: d, type, action, updatedFrom, organizationId } = payload;
  if (organizationId !== c.organisationId)
    return { reason: "Different workspace" };
  if (!d?.id) return { reason: "Missing event source" };
  let event;
  if (type === "Issue" && action === "create") event = "issue_created";
  if (type === "Issue" && action === "update" && c.labelId) {
    const ids = (item) =>
      Array.isArray(item?.labelIds)
        ? item.labelIds
        : Array.isArray(item?.labels)
          ? item.labels.map((x) => x?.id)
          : null;
    const before = ids(updatedFrom);
    if (!before || before.includes(c.labelId) || !ids(d)?.includes(c.labelId))
      return { reason: "Selected label was not added" };
    event = "issue_labeled";
  }
  if (type === "Comment" && action === "create") {
    if (!(d.parentId || d.parent?.id)) return { reason: "Top-level comment" };
    event = "comment_reply";
  }
  if (!event || !c.triggers.includes(event))
    return { event, reason: "No enabled trigger" };
  const eventId = [
    event,
    d.id,
    event === "issue_labeled" ? (d.updatedAt ?? payload.createdAt) : "",
  ].join("/");
  if (event === "comment_reply") {
    const source = d.issueId ?? d.issue?.id;
    if (!source) return { event, reason: "Missing parent issue" };
    return {
      event,
      request: { event, eventId, source, comment: d.body ?? "" },
    };
  }
  return issueDetails({ event, eventId, source: d.id, comment: "" }, d, c);
}

export function issueDetails(request, issue, config) {
  const { event } = request;
  if ((issue.teamId ?? issue.team?.id) !== config.teamId)
    return { event, reason: "Different team" };
  if (!issue.title) return { event, reason: "Missing issue title" };
  return {
    event,
    request: {
      ...request,
      identifier: issue.identifier ?? config.teamKey + "-" + issue.number,
      title: issue.title,
      description: issue.description ?? "",
    },
  };
}

export function linearIntake(client) {
  return {
    route: ({ organisationId, teamId }) =>
      JSON.stringify([organisationId, teamId]),
    scope(value) {
      check(
        value.length <= 24,
        "Enter a Linear team key of up to 24 characters.",
      );
      return value.toUpperCase();
    },
    connect: (key, config) => client.test(key, config.teamKey, config.label),
    receive(raw, headers, secret, config) {
      const payload = verify(
        raw,
        headers.get(intakes.linear.signatureHeader),
        secret,
      );
      return {
        ...prepareDelivery(payload, config),
        sameWorkspace: payload.organizationId === config.organisationId,
      };
    },
    async resolve(request, config, credentials) {
      if (request.event !== "comment_reply") return { request };
      const issue = await client.parent(credentials().key, request.source);
      return issueDetails(request, issue, config);
    },
  };
}
