import { harnessModel } from "@cogs/contracts";
import { check } from "./errors.js";

// Only project picker fields. CLI responses can also contain account details,
// local configuration, commands and other unrelated metadata.
export function modelCatalog(entries) {
  const models = new Map();
  for (const entry of entries) {
    const result = harnessModel.safeParse(entry);
    if (!result.success || models.has(entry.id)) continue;
    const model = result.data;
    model.thinkingLevels = [...new Set(model.thinkingLevels)];
    if (!model.thinkingLevels.includes(model.defaultThinkingLevel))
      delete model.defaultThinkingLevel;
    models.set(model.id, model);
  }
  check(
    models.size,
    "The selected CLI returned no usable models. Check for updates and try again.",
    502,
  );
  return [...models.values()];
}

export function checkModel(models, { model, thinkingLevel }) {
  const selected = models.find((item) => item.id === model);
  check(selected, "Choose a model offered by the selected CLI.");
  check(
    thinkingLevel === undefined ||
      selected.thinkingLevels.includes(thinkingLevel),
    "Choose a thinking level offered by the selected model.",
  );
}
