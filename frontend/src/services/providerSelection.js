export function resolveProvider(savedProvider, configuredProviders) {
  const preferredProvider = savedProvider || "groq";
  const provider = configuredProviders.includes(preferredProvider)
    ? preferredProvider
    : configuredProviders.includes("groq")
      ? "groq"
      : configuredProviders[0] ?? "";

  return {
    provider,
    changed: Boolean(savedProvider && savedProvider !== provider),
  };
}

export function providerSubmission(provider, configuredProviders) {
  if (!provider || !configuredProviders.includes(provider)) {
    throw new Error("No configured provider is selected.");
  }
  return [provider];
}
