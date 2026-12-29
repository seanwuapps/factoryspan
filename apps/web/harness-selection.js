// A step owns only its selection. All steps can share one discovery result.
export function selectModel(harness, modelId) {
  const models = harness.models;
  const model = modelId
    ? models.find((item) => item.id === modelId)
    : (models.find((item) => item.isDefault) ?? models[0]);
  return {
    harness: harness.id,
    model: model.id,
    thinkingLevel: model.defaultThinkingLevel,
  };
}

export function resolveSelection(harnesses, selection) {
  const ready = harnesses.filter(
    (h) => h.status === "ready" && h.models?.length,
  );
  const value = selection ?? (ready.length === 1 ? selectModel(ready[0]) : {});
  const models = ready.find((h) => h.id === value.harness)?.models ?? [];
  const model = models.find((item) => item.id === value.model);
  const levels = model?.thinkingLevels ?? [];
  const valid =
    !!model &&
    (value.thinkingLevel === undefined || levels.includes(value.thinkingLevel));
  return { value, models, levels, valid };
}
