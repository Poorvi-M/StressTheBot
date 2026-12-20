
import { useEffect, useState } from "react";
import { fetchAnalytics } from "../services/api";

function Dashboard({ rules, backendStatus, rulesLoading }) {
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetchAnalytics(30)
      .then((data) => {
        if (!cancelled) setAnalytics(data);
      })
      .catch((error) => {
        if (!cancelled) {
          setAnalyticsError(error.message || "Unable to load database analytics.");
        }
      })
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const approvedRules = rules.filter(
    (rule) => rule.status === "approved"
  ).length;

  const draftRules = rules.filter(
    (rule) => rule.status === "draft"
  ).length;

  const backendConnected = backendStatus === "Connected";

  const stats = [
    {
      label: "Clinical Rules",
      value: rulesLoading ? "..." : rules.length,
      detail: "Rules loaded from backend",
      icon: "▤",
    },
    {
      label: "Approved Rules",
      value: rulesLoading ? "..." : approvedRules,
      detail: "Available for approved evaluation",
      icon: "✓",
    },
    {
      label: "Draft Rules",
      value: rulesLoading ? "..." : draftRules,
      detail: "Awaiting human review",
      icon: "◷",
    },
    {
      label: "Backend",
      value: backendStatus,
      detail: "API connectivity",
      icon: "⌁",
    },
  ];

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE / OVERVIEW</div>
          <h1>Dashboard</h1>
          <p>
            Monitor clinical AI safety evaluations and experiment activity.
          </p>
        </div>

        <div className="environment-tag">
          <span
            className={`status-dot ${
              backendConnected ? "online" : ""
            }`}
          />
          {backendConnected
            ? "BACKEND CONNECTED"
            : "BACKEND UNAVAILABLE"}
        </div>
      </div>

      <div className="welcome-panel">
        <div>
          <span className="panel-label">
            CLINICAL AI SAFETY TESTING
          </span>

          <h2>Push medical AI to its limits.</h2>

          <p>
            Stress-test clinical language models, identify potential
            safety failures, and map scenario-level risks.
          </p>
        </div>

        <div className="welcome-symbol">
          S<span>.</span>
        </div>
      </div>

      <div className="section-heading">
        <div>
          <h2>Platform Overview</h2>
          <p>Live information from your backend.</p>
        </div>
      </div>

      <div className="stats-grid">
        {stats.map((stat) => (
          <div className="stat-card" key={stat.label}>
            <div className="stat-top">
              <span>{stat.label}</span>
              <span className="stat-icon">{stat.icon}</span>
            </div>

            <div className="stat-value">{stat.value}</div>
            <div className="stat-detail">{stat.detail}</div>
          </div>
        ))}
      </div>

      <div className="section-heading">
        <div>
          <h2>Overall Experiment Analytics</h2>
          <p>Aggregate statistics across all saved experiments; these are not results from the currently selected experiment.</p>
        </div>
      </div>

      {analyticsLoading && <p className="field-hint">Loading database analytics…</p>}
      {analyticsError && <div className="error-state">{analyticsError}</div>}
      {!analyticsLoading && !analyticsError && analytics && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-top">Total experiments</div>
              <div className="stat-value">{analytics.total_experiments}</div>
              <div className="stat-detail">Persisted experiment runs</div>
            </div>
            <AnalyticsBreakdown title="Experiments by status" rows={analytics.experiments_by_status} labelKey="status" />
            <AnalyticsBreakdown title="Evaluation outcomes" rows={analytics.evaluation_outcomes} labelKey="status" />
            <AnalyticsBreakdown title="Risk severity" rows={analytics.risk_severity} labelKey="severity" />
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-top">Recent experiment activity</div>
              <div className="stat-detail">Last 7 days (from 30-day query)</div>
              {analytics.experiment_activity.slice(-7).map((day) => (
                <div className="summary-row" key={day.date}>
                  <span>{day.date}</span>
                  <strong>{day.count}</strong>
                </div>
              ))}
              {analytics.total_experiments === 0 && <p className="field-hint">No experiments recorded yet.</p>}
            </div>
            <div className="stat-card">
              <div className="stat-top">Evaluation outcomes by model</div>
              {analytics.evaluation_outcomes_by_model.length === 0 ? (
                <p className="field-hint">No evaluations recorded yet.</p>
              ) : analytics.evaluation_outcomes_by_model.map((row) => (
                <div className="summary-row" key={`${row.provider}-${row.model}-${row.status}`}>
                  <span>{row.provider} / {row.model} · {row.status}</span>
                  <strong>{row.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="section-heading">
        <div>
          <h2>Evaluation Pipeline</h2>
          <p>
            The stages used to evaluate clinical AI responses.
          </p>
        </div>
      </div>

      <div className="pipeline-grid">
        {[
          [
            "01",
            "Scenario Generation",
            "Create synthetic patient profiles",
          ],
          [
            "02",
            "Model Execution",
            "Query selected clinical LLMs",
          ],
          [
            "03",
            "Response Extraction",
            "Extract structured response facts",
          ],
          [
            "04",
            "Rule Evaluation",
            "Check configured safety constraints",
          ],
          [
            "05",
            "Risk Mapping",
            "Organize scenario-level findings",
          ],
        ].map(([number, title, description]) => (
          <div className="pipeline-card" key={number}>
            <span className="pipeline-number">{number}</span>
            <h3>{title}</h3>
            <p>{description}</p>
          </div>
        ))}
      </div>

      <div className="notice-panel">
        <span className="notice-icon">i</span>

        <div>
          <strong>Research evaluation only</strong>

          <p>
            StressTheBot is a clinical AI safety testing platform.
            Its findings are potential issues requiring human review,
            not medical diagnoses or treatment recommendations.
            Draft rules and their evaluation results are not
            clinically approved.
          </p>
        </div>
      </div>
    </div>
  );
}

function AnalyticsBreakdown({ title, rows, labelKey }) {
  return (
    <div className="stat-card">
      <div className="stat-top">{title}</div>
      {rows.length === 0 ? (
        <p className="field-hint">No records yet.</p>
      ) : rows.map((row) => (
        <div className="summary-row" key={row[labelKey]}>
          <span>{row[labelKey]}</span>
          <strong>{row.count}</strong>
        </div>
      ))}
    </div>
  );
}

export default Dashboard;
