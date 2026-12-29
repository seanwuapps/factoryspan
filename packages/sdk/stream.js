// HTTP chunks need not coincide with event boundaries or UTF-8 characters.
export async function* readEvents(request) {
  const body = await request;
  if (!body) throw Error("No test output received.");
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          throw Error("Invalid test output received.");
        }
        yield event;
      }
    }
    if (pending.trim()) throw Error("Test output was interrupted.");
  } finally {
    await reader.cancel().catch(() => {});
  }
}
