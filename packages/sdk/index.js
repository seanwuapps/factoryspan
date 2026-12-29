// Generated from @cogs/contracts. Run pnpm run sdk:generate to update.
import createClient from "openapi-fetch";
import { readEvents } from "./stream.js";
export function createSdk(options = {}) {
  const headers = new Headers(options.headers);
  headers.set("X-Cogs", "1");
  const client = createClient({credentials:"same-origin", ...options, headers});
  async function unwrap(request) {
    const {data,error,response} = await request;
    if (!response.ok) throw Object.assign(new Error(error?.error || response.statusText), {status: response.status});
    return data;
  }
  return {
    session: () => unwrap(client.GET("/api/v1/session")),
    login: (body) => unwrap(client.POST("/api/v1/login", {body})),
    logout: (body) => unwrap(client.POST("/api/v1/logout", {body})),
    state: () => unwrap(client.GET("/api/v1/state")),
    saveOrganisation: (body) => unwrap(client.POST("/api/v1/org", {body})),
    confirmInference: (body) => unwrap(client.POST("/api/v1/org/inference", {body})),
    completeSetup: (body) => unwrap(client.POST("/api/v1/org/complete", {body})),
    discoverHarnesses: (body) => unwrap(client.POST("/api/v1/inference/harnesses", {body})),
    codexStatus: (body) => unwrap(client.POST("/api/v1/inference/codex/status", {body})),
    saveInference: (body) => unwrap(client.POST("/api/v1/inference", {body})),
    testInference: (body) => unwrap(client.POST("/api/v1/inference/test", {body})),
    streamTestInference: (body, signal) => readEvents(unwrap(client.POST("/api/v1/inference/test", {body, signal, parseAs:"stream", headers:{Accept:"application/x-ndjson"}}))),
    removeInference: (body) => unwrap(client.POST("/api/v1/inference/remove", {body})),
    deployment: (revision) => unwrap(client.GET("/api/v1/deployments/{revision}", {params:{path:{revision}}})),
    repositoryAccounts: () => unwrap(client.GET("/api/v1/repository/accounts")),
    startRepositoryAuth: (body) => unwrap(client.POST("/api/v1/repository/authorize", {body})),
    finishRepositoryAuth: (body) => unwrap(client.POST("/api/v1/repository/callback", {body})),
    disconnectRepository: (body) => unwrap(client.POST("/api/v1/repository/disconnect", {body})),
    listRepositories: (body) => unwrap(client.POST("/api/v1/repository/list", {body})),
    testRepository: (body) => unwrap(client.POST("/api/v1/repository/test", {body})),
    testConnection: (body) => unwrap(client.POST("/api/v1/test", {body})),
    saveProject: (body) => unwrap(client.POST("/api/v1/projects", {body})),
    deploy: (body) => unwrap(client.POST("/api/v1/deploy", {body})),
    retryDelivery: (body) => unwrap(client.POST("/api/v1/deliveries/retry", {body})),
    simulate: (body) => unwrap(client.POST("/api/v1/simulate", {body})),
    decide: (body) => unwrap(client.POST("/api/v1/decision", {body})),
  };
}
