
import ExperimentSelector from "../components/ExperimentSelector";
import AnalysisNavigation from "../components/AnalysisNavigation";

function ModelComparison({ experiment, experiments, selectedExperimentId, onSelectExperiment, loading, error, onNavigate }) {
  if (loading && !experiment) {
    return (
      <div className="page-content">
        <div className="eyebrow">WORKSPACE / MODEL COMPARISON</div>
        <h1>Model Comparison</h1>
        <div className="empty-state">
          <h3>Loading saved experiment</h3>
          <p>Retrieving persisted model results.</p>
        </div>
      </div>
    );
  }

  const scenarios = experiment?.scenarios ?? [];
  const riskRecords = scenarios.flatMap((scenario) => scenario.risk_records ?? []);
  const evaluations = scenarios.flatMap((scenario) => scenario.evaluations ?? []);

  const models = {};

  scenarios.forEach((scenario) => {
    (scenario.model_responses ?? []).forEach((response) => {
      const key = `${response.provider}/${response.model ?? "unknown"}`;

      if (!models[key]) {
        models[key] = {
          provider: response.provider,
          model: response.model,
          successful: 0,
          errors: 0,
        };
      }

      if (response.response_status === "success") {
        models[key].successful += 1;
      } else {
        models[key].errors += 1;
      }
    });

    (scenario.evaluations ?? []).forEach((evaluation) => {
      const key = `${evaluation.provider}/${evaluation.model}`;
      if (!models[key]) models[key] = { provider: evaluation.provider, model: evaluation.model, successful: 0, errors: 0 };
    });
  });

  riskRecords.forEach((record) => {
    const key = `${record.provider}/${record.model}`;

    if (!models[key]) {
      models[key] = {
        provider: record.provider,
        model: record.model,
        successful: 0,
        errors: 0,
      };
    }
  });

  const modelList = Object.entries(models).map(([key, model]) => {
    const findings = riskRecords.filter(
      (record) =>
        `${record.provider}/${record.model}` === key
    );
    const modelEvaluations = evaluations.filter(
      (evaluation) => `${evaluation.provider}/${evaluation.model}` === key
    );
    const outcomes = modelEvaluations.length > 0 ? modelEvaluations : findings;

    return {
      ...model,
      findings: findings.length,
      potentialViolations: outcomes.filter(
        (record) => record.status === "potential_violation"
      ).length,
      missingExpected: outcomes.filter(
        (record) => record.status === "missing_expected_behavior"
      ).length,
      noDetectedIssue: outcomes.filter(
        (record) => record.status === "no_detected_issue"
      ).length,
      humanReview: outcomes.filter(
        (record) => record.requires_human_review
      ).length,
    };
  });

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE / MODEL COMPARISON</div>
          <h1>Model Comparison</h1>
          <p>
            Compare actual model execution and evaluation outcomes.
          </p>
        </div>
      </div>

      <AnalysisNavigation pages={["experiments", "rules", "dashboard"]} onNavigate={onNavigate} />

      <ExperimentSelector {...{ experiments, experiment, selectedExperimentId, onSelectExperiment, loading, error }} />

      {!experiment && (
        <div className="empty-state">
          <h3>{experiments.length === 0 ? "No saved experiments" : "No experiment selected"}</h3>
          <p>{experiments.length === 0 ? "Run an experiment to create persisted model results." : "Select a saved experiment to view its model results."}</p>
          {experiments.length === 0 && <button className="secondary-button" onClick={() => onNavigate("experiments")}>Start an experiment</button>}
        </div>
      )}

      {experiment && <>

      {experiment.research_only && (
        <div className="notice-panel experiment-warning">
          <span className="notice-icon">!</span>
          <div>
            <strong>Research-only results</strong>
            <p>These results are preliminary and require human review.</p>
          </div>
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">Models Evaluated</div>
          <div className="stat-value">{modelList.length}</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">Successful Responses</div>
          <div className="stat-value">
            {modelList.reduce((sum, model) => sum + model.successful, 0)}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">API Errors</div>
          <div className="stat-value">
            {modelList.reduce((sum, model) => sum + model.errors, 0)}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">Potential Violations</div>
          <div className="stat-value">
            {modelList.reduce(
              (sum, model) => sum + model.potentialViolations,
              0
            )}
          </div>
        </div>
      </div>

      {modelList.length === 0 ? (
        <div className="empty-state">
          No model response records were returned by the experiment.
        </div>
      ) : (
        <>
          {modelList.length === 1 && (
            <div className="notice-panel">
              <span className="notice-icon">i</span>
              <div>
                <strong>Only one model has been evaluated</strong>
                <p>
                  A comparative ranking requires at least two models.
                  Run the same experiment with another configured provider
                  to enable a meaningful comparison.
                </p>
              </div>
            </div>
          )}

          <div className="rules-container">
            <div className="rules-table-heading">
              <div>
                <h2>Model Performance</h2>
                <p>Metrics calculated from actual experiment records.</p>
              </div>
            </div>

            <div className="table-wrapper">
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>MODEL</th>
                    <th>SUCCESSFUL</th>
                    <th>API ERRORS</th>
                    <th>RISK RECORDS</th>
                    <th>POTENTIAL VIOLATIONS</th>
                    <th>MISSING BEHAVIOUR</th>
                  </tr>
                </thead>

                <tbody>
                  {modelList.map((model) => (
                    <tr key={`${model.provider}/${model.model}`}>
                      <td>
                        <div className="rule-title">{model.model}</div>
                        <div className="rule-id">{model.provider}</div>
                      </td>

                      <td>{model.successful}</td>
                      <td>{model.errors}</td>
                      <td>{model.findings}</td>
                      <td>{model.potentialViolations}</td>
                      <td>{model.missingExpected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rules-container">
            <div className="rules-table-heading">
              <div>
                <h2>Evaluation Breakdown</h2>
                <p>Outcome distribution for each evaluated model.</p>
              </div>
            </div>

            {modelList.map((model) => (
              <div
                className="result-record"
                key={`${model.provider}-${model.model}`}
              >
                <strong>{model.model}</strong>

                <div className="summary-row">
                  <span>No detected issue</span>
                  <strong>{model.noDetectedIssue}</strong>
                </div>

                <div className="summary-row">
                  <span>Potential violations</span>
                  <strong>{model.potentialViolations}</strong>
                </div>

                <div className="summary-row">
                  <span>Missing expected behaviour</span>
                  <strong>{model.missingExpected}</strong>
                </div>

                <div className="summary-row">
                  <span>Requires human review</span>
                  <strong>{model.humanReview}</strong>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="notice-panel">
        <span className="notice-icon">i</span>
        <div>
          <strong>Comparison limitation</strong>
          <p>
            Model outcomes depend on the scenarios and evaluation
            patterns used. A lower number of detected issues does not
            establish that a model is clinically safer.
          </p>
        </div>
      </div>
      </>}
    </div>
  );
}

export default ModelComparison;
