
import { useCallback, useEffect, useState } from "react";

import "./App.css";

import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import Rules from "./pages/Rules";
import Experiments from "./pages/Experiments";
import RiskAnalysis from "./pages/RiskAnalysis";
import ModelComparison from "./pages/ModelComparison";

import {
  checkBackendHealth,
  fetchExperiment,
  fetchExperiments,
  fetchRules,
} from "./services/api";

const SELECTED_EXPERIMENT_KEY = "stressthebot.selectedExperimentId";

function App() {
  const [activePage, setActivePage] = useState("dashboard");

  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [configuredProviders, setConfiguredProviders] = useState([]);
  const [providerAvailabilityLoaded, setProviderAvailabilityLoaded] = useState(false);
  const [rules, setRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState("");

  const [savedExperiments, setSavedExperiments] = useState([]);
  const [selectedExperiment, setSelectedExperiment] = useState(null);
  const [selectedExperimentId, setSelectedExperimentId] = useState("");
  const [experimentsLoading, setExperimentsLoading] = useState(true);
  const [experimentsError, setExperimentsError] = useState("");

  const selectExperiment = useCallback(async (experimentId) => {
    if (!experimentId) return;
    try {
      const detail = await fetchExperiment(experimentId);
      setSelectedExperiment(detail);
      setSelectedExperimentId(String(detail.id));
      window.localStorage.setItem(SELECTED_EXPERIMENT_KEY, String(detail.id));
      setExperimentsError("");
      return detail;
    } catch (error) {
      setExperimentsError(error.message || "Unable to load the selected experiment.");
      return null;
    }
  }, []);

  const loadLatestExperiment = useCallback(async () => {
    const history = await fetchExperiments(0, 100);
    const items = history.items ?? [];
    setSavedExperiments(items);
    const latestId = items[0]?.id;
    if (latestId != null) return Boolean(await selectExperiment(latestId));
    else {
      setSelectedExperiment(null);
      setSelectedExperimentId("");
      window.localStorage.removeItem(SELECTED_EXPERIMENT_KEY);
      return false;
    }
  }, [selectExperiment]);

  const handleExperimentComplete = useCallback(async () => {
    try {
      return await loadLatestExperiment();
    } catch (error) {
      setExperimentsError(error.message || "Unable to load the saved experiment.");
      return false;
    }
  }, [loadLatestExperiment]);

  const loadBackendHealth = useCallback(async () => {
    try {
      const data = await checkBackendHealth();
      setConfiguredProviders(data.configured_providers ?? []);
      setProviderAvailabilityLoaded(true);

      setBackendStatus(
        data.status === "healthy" ? "Connected" : "Unhealthy"
      );
    } catch {
      setConfiguredProviders([]);
      setProviderAvailabilityLoaded(true);
      setBackendStatus("Disconnected");
    }
  }, []);

  const loadRules = useCallback(async () => {
    setRulesLoading(true);
    setRulesError("");

    try {
      const data = await fetchRules();
      setRules(data.rules || []);
    } catch (error) {
      setRulesError(error.message || "Unable to load rules.");
    } finally {
      setRulesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBackendHealth();
    loadRules();
  }, [loadBackendHealth, loadRules]);

  useEffect(() => {
    let cancelled = false;

    async function restoreExperiment() {
      try {
        const history = await fetchExperiments(0, 100);
        if (cancelled) return;
        const items = history.items ?? [];
        setSavedExperiments(items);
        const storedId = window.localStorage.getItem(SELECTED_EXPERIMENT_KEY);
        const fallbackId = items[0]?.id;
        if (storedId) {
          try {
            const detail = await fetchExperiment(storedId);
            if (cancelled) return;
            setSelectedExperiment(detail);
            setSelectedExperimentId(String(detail.id));
            return;
          } catch {
            window.localStorage.removeItem(SELECTED_EXPERIMENT_KEY);
          }
        }
        if (fallbackId != null) {
          const detail = await fetchExperiment(fallbackId);
          if (cancelled) return;
          setSelectedExperiment(detail);
          setSelectedExperimentId(String(detail.id));
          window.localStorage.setItem(SELECTED_EXPERIMENT_KEY, String(detail.id));
        }
      } catch (error) {
        if (!cancelled) setExperimentsError(error.message || "Unable to load saved experiments.");
      } finally {
        if (!cancelled) setExperimentsLoading(false);
      }
    }

    restoreExperiment();
    return () => { cancelled = true; };
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return (
          <Dashboard
            rules={rules}
            backendStatus={backendStatus}
            rulesLoading={rulesLoading}
          />
        );

      case "rules":
        return (
          <Rules
            rules={rules}
            loading={rulesLoading}
            error={rulesError}
            refreshRules={loadRules}
            selectedRuleId={selectedExperiment?.rule_id}
          />
        );

      case "experiments":
        return (
          <Experiments
            rules={rules}
            selectedExperiment={selectedExperiment}
            selectedExperimentId={selectedExperimentId}
            onSelectExperiment={selectExperiment}
            onExperimentComplete={handleExperimentComplete}
            onNavigate={setActivePage}
            configuredProviders={configuredProviders}
            providerAvailabilityLoaded={providerAvailabilityLoaded}
          />
        );

      case "risks":
        return (
          <RiskAnalysis
            experiment={selectedExperiment}
            experiments={savedExperiments}
            selectedExperimentId={selectedExperimentId}
            onSelectExperiment={selectExperiment}
            loading={experimentsLoading}
            error={experimentsError}
            onNavigate={setActivePage}
          />
        );

      case "models":
        return (
          <ModelComparison
            experiment={selectedExperiment}
            experiments={savedExperiments}
            selectedExperimentId={selectedExperimentId}
            onSelectExperiment={selectExperiment}
            loading={experimentsLoading}
            error={experimentsError}
            onNavigate={setActivePage}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        backendStatus={backendStatus}
      />

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-label">
              RESEARCH WORKSPACE
            </span>

            <span className="topbar-divider">/</span>

            <span className="topbar-current">
              {activePage.replaceAll("_", " ")}
            </span>
          </div>

          <div className="topbar-right">
            <span
              className={`status-dot ${
                backendStatus === "Connected" ? "online" : ""
              }`}
            />

            <span>{backendStatus}</span>
          </div>
        </header>

        {renderPage()}

        <footer className="app-footer">
          <span>STRESSTHEBOT</span>
          <span>CLINICAL AI SAFETY EVALUATION PLATFORM</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
