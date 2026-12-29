import test from "node:test";
import assert from "node:assert/strict";
import {
  formatRepositoryRemote,
  parseRepositoryRemote,
} from "../apps/web/repository-remote.js";

test("HTTPS and SSH remotes resolve to the existing repository binding", () => {
  const github = { codeForge: "github", owner: "Org", name: "App" };
  const gitlab = { codeForge: "gitlab", owner: "org/group", name: "app" };
  for (const remote of [
    "https://github.com/Org/App.git",
    " https://github.com/Org/App/ ",
    "git@github.com:Org/App.git",
    "ssh://git@github.com/Org/App.git",
  ]) {
    assert.deepEqual(parseRepositoryRemote(remote), github);
  }
  for (const remote of [
    "https://gitlab.com/org/group/app.git",
    "git@gitlab.com:org/group/app.git",
    "ssh://git@gitlab.com/org/group/app.git",
  ]) {
    assert.deepEqual(parseRepositoryRemote(remote), gitlab);
  }
  for (const repository of [github, gitlab, { ...github, name: "app.git" }]) {
    assert.deepEqual(
      parseRepositoryRemote(formatRepositoryRemote(repository)),
      repository,
    );
  }
  assert.equal(formatRepositoryRemote(null), "");
  assert.equal(parseRepositoryRemote("  "), null);
});

test("invalid or unsupported remotes cannot clear or save a repository", () => {
  for (const remote of [
    "https://github.com/owner",
    "https://github.com/owner/repo/tree/main",
    "https://github.com/owner/../repo",
    "https://gitlab.com/owner//repo",
    "https://gitlab.com/owner/.git",
    "https://github.com/owner/repo?ref=main",
    "https://github.com/owner/repo#readme",
    "https://github.com.evil.example/owner/repo",
    "https://token@github.com/owner/repo",
    "git@other.example:owner/repo.git",
    `https://github.com/${"a".repeat(201)}/repo`,
    `https://github.com/owner/${"b".repeat(101)}`,
  ]) {
    assert.equal(parseRepositoryRemote(remote), undefined, remote);
  }
});
