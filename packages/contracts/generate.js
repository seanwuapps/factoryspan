import openapiTS, { astToString } from "openapi-typescript";
import SwaggerParser from "@apidevtools/swagger-parser";
import { readFileSync, writeFileSync } from "node:fs";
import { specification } from "./index.js";

const doc = specification();
await SwaggerParser.validate(structuredClone(doc));
const write = (name, content) => {
  const path = new URL(name, import.meta.url);
  if (process.argv.includes("--check")) {
    if (readFileSync(path, "utf8") !== content)
      throw Error("Stale " + name + ". Run pnpm run sdk:generate");
  } else writeFileSync(path, content);
};
write("openapi.json", JSON.stringify(doc, null, 2) + "\n");
const header =
  "// Generated from @cogs/contracts. Run pnpm run sdk:generate to update.\n";
write("../sdk/operations.d.ts", header + astToString(await openapiTS(doc)));
let js =
  header +
  `import createClient from "openapi-fetch";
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
  return {\n`;
let types =
  header +
  `import type {ClientOptions} from "openapi-fetch";
import type {operations} from "./operations.js";
export type {paths,operations} from "./operations.js";
export declare function createSdk(options?: ClientOptions): {\n`;
for (const [url, path] of Object.entries(doc.paths)) {
  if (!url.startsWith("/api/")) continue;
  const [method, op] = Object.entries(path)[0];
  const name = op.operationId;
  const body = method === "post";
  const param = op.parameters.length > 0;
  const args = body ? "body" : param ? "revision" : "";
  const opts = body ? ", {body}" : param ? ", {params:{path:{revision}}}" : "";
  js +=
    "    " +
    name +
    ": (" +
    args +
    ") => unwrap(client." +
    method.toUpperCase() +
    '("' +
    url +
    '"' +
    opts +
    ")),\n";
  const operation = 'operations["' + name + '"]';
  const input = body
    ? "body: " + operation + '["requestBody"]["content"]["application/json"]'
    : param
      ? "revision: string"
      : "";
  types +=
    "  " +
    name +
    "(" +
    input +
    "): Promise<" +
    operation +
    '["responses"][200]["content"]["application/json"]>;\n';
  if (op.responses[200].content["application/x-ndjson"]) {
    const streamName = "stream" + name[0].toUpperCase() + name.slice(1);
    js += `    ${streamName}: (body, signal) => readEvents(unwrap(client.POST("${url}", {body, signal, parseAs:"stream", headers:{Accept:"application/x-ndjson"}}))),\n`;
    types += `  ${streamName}(${input}, signal?: AbortSignal): AsyncIterable<${operation}["responses"][200]["content"]["application/x-ndjson"]>;\n`;
  }
}
write("../sdk/index.js", js + "  };\n}\n");
write("../sdk/index.d.ts", types + "};\n");
