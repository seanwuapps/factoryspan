export function requiredSetupStep(org, inference) {
  if (!org?.name?.trim()) return "organisation";
  if (!org.inferenceReviewed || !inference?.enabled || inference.incomplete)
    return "inference";
}
