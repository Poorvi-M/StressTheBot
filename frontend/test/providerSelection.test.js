import assert from "node:assert/strict";
import test from "node:test";

import { providerSubmission, resolveProvider } from "../src/services/providerSelection.js";

test("restores Groq and submits the provider shown in the dropdown", () => {
  const resolved = resolveProvider("groq", ["groq", "openai"]);
  assert.equal(resolved.provider, "groq");
  assert.deepEqual(providerSubmission(resolved.provider, ["groq", "openai"]), ["groq"]);
});

test("replaces an unavailable mock provider and submits the configured fallback", () => {
  const resolved = resolveProvider("mock", ["groq"]);
  assert.deepEqual(resolved, { provider: "groq", changed: true });
  assert.deepEqual(providerSubmission(resolved.provider, ["groq"]), ["groq"]);
});

test("does not permit submission when no provider is configured", () => {
  const resolved = resolveProvider("mock", []);
  assert.equal(resolved.provider, "");
  assert.throws(() => providerSubmission(resolved.provider, []), /No configured provider/);
});
