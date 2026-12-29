import { check, InputError } from "./errors.js";

const hosts = {
  github: {
    endpoint: (path) => "https://api.github.com/repos/" + path,
    path: (data) => data.full_name,
    nested: false,
  },
  gitlab: {
    endpoint: (path) =>
      "https://gitlab.com/api/v4/projects/" + encodeURIComponent(path),
    path: (data) => data.path_with_namespace,
    nested: true,
  },
};

// Repository bindings are independent of both intake and the local deployment Git tree.
export function repositoryAdapter(repository, request = fetch) {
  const { codeForge, owner, name, repositoryId } = repository;
  check(Object.hasOwn(hosts, codeForge), "Unknown code host.");
  const host = hosts[codeForge];
  const parts = owner.split("/");
  check(
    (host.nested || parts.length === 1) &&
      [...parts, name].every((part) =>
        /^(?!\.{1,2}$)[a-z0-9_.-]+$/i.test(part),
      ),
    "Enter a valid namespace and repository name.",
  );
  const path = owner + "/" + name;
  return {
    async test() {
      check(
        !repositoryId,
        "Use the connected account to verify this repository.",
      );
      try {
        const response = await request(host.endpoint(path), {
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            Accept: "application/json",
            "User-Agent": "Spinning-Cogs",
          },
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (
          data.private === true ||
          (data.visibility && data.visibility !== "public") ||
          host.path(data).toLowerCase() !== path.toLowerCase() ||
          typeof data.default_branch !== "string"
        )
          throw Error();
        return { defaultBranch: data.default_branch };
      } catch {
        throw new InputError(
          "Could not verify public repository metadata. Check the path and public access.",
          502,
        );
      }
    },
  };
}
