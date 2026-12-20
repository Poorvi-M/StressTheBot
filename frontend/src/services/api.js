const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "")
).replace(/\/+$/, "");

export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);

  if (!response.ok) {
    throw new Error("Backend health check failed");
  }

  return response.json();
}

export async function fetchRules() {
  const response = await fetch(`${API_BASE_URL}/api/rules/`);

  if (!response.ok) {
    throw new Error(`Unable to fetch rules: ${response.status}`);
  }

  return response.json();
}

export async function runExperiment(experimentConfig) {
  const response = await fetch(
    `${API_BASE_URL}/api/experiments/run`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(experimentConfig),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail || "Experiment execution failed"
    );
  }

  return data;
}

export async function fetchExperiments(skip = 0, limit = 10) {
  const response = await fetch(
    `${API_BASE_URL}/api/experiments?skip=${skip}&limit=${limit}`
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || `Unable to fetch experiments: ${response.status}`);
  }

  return data;
}

export async function fetchExperiment(experimentId) {
  const response = await fetch(
    `${API_BASE_URL}/api/experiments/${experimentId}`
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || `Unable to fetch experiment: ${response.status}`);
  }

  return data;
}

export async function fetchAnalytics(days = 30) {
  const response = await fetch(`${API_BASE_URL}/api/analytics?days=${days}`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || `Unable to fetch analytics: ${response.status}`);
  }

  return data;
}
