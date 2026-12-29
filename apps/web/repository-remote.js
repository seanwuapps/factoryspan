export function formatRepositoryRemote(repository) {
  if (!repository) return "";
  const { codeForge, owner, name } = repository;
  return `https://${codeForge}.com/${owner}/${name}.git`;
}

export function parseRepositoryRemote(remote) {
  const value = remote.trim();
  if (!value) return null;

  const match =
    /^(?:https:\/\/|ssh:\/\/git@)(github\.com|gitlab\.com)\/(.+)$/i.exec(
      value,
    ) ?? /^git@(github\.com|gitlab\.com):(.+)$/i.exec(value);
  if (!match) return undefined;

  const codeForge = match[1].toLowerCase().split(".")[0];
  const parts = match[2]
    .replace(/\/$/, "")
    .replace(/\.git$/, "")
    .split("/");
  if (
    parts.length < 2 ||
    (codeForge === "github" && parts.length !== 2) ||
    !parts.every((part) => /^(?!\.{1,2}$)[a-z0-9_.-]+$/i.test(part))
  )
    return undefined;

  const name = parts.pop();
  const owner = parts.join("/");
  if (owner.length > 200 || name.length > 100) return undefined;
  return { codeForge, owner, name };
}
