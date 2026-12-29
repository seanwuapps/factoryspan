import { createSdk } from "@cogs/sdk";

// Compile the public surface as a consumer would, without importing API routes.
export async function example(client = createSdk()) {
  const id = crypto.randomUUID();
  const factory = crypto.randomUUID();
  const { revision } = await client.deploy({ id: factory, name: "Delivery" });
  await client.saveProject({
    id,
    factory,
    name: "Reports",
    mode: "sandbox",
    teamKey: "ENG",
    triggers: ["issue_created"],
  });
  const run = await client.simulate({
    id,
    title: "Export reports",
    description: "Allow exporting monthly reports.",
  });
  const history = await client.state();
  const title: string | undefined = history.runs.find(
    (r) => r.id === run.id,
  )?.title;
  const files: Record<string, string> = await client.deployment(revision);
  return { title, files };
}
