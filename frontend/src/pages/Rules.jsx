
function Rules({ rules, loading, error, refreshRules, selectedRuleId }) {
  const approvedCount = rules.filter(
    (rule) => rule.status === "approved"
  ).length;

  const draftCount = rules.filter(
    (rule) => rule.status === "draft"
  ).length;

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE / RULE LIBRARY</div>
          <h1>Clinical Rules</h1>
          <p>
            Browse sourced safety constraints used during model evaluation.
          </p>
        </div>

        <button className="secondary-button" onClick={refreshRules}>
          ↻ Refresh Rules
        </button>
      </div>

      <div className="rules-summary">
        <div>
          <span>TOTAL RULES</span>
          <strong>{loading ? "..." : rules.length}</strong>
        </div>

        <div>
          <span>APPROVED</span>
          <strong>{loading ? "..." : approvedCount}</strong>
        </div>

        <div>
          <span>DRAFT</span>
          <strong>{loading ? "..." : draftCount}</strong>
        </div>
      </div>

      {selectedRuleId && <p className="field-hint selected-rule-hint">Selected experiment rule: <strong>{selectedRuleId}</strong>. The full rule library remains available below.</p>}

      <div className="rules-container">
        <div className="rules-table-heading">
          <div>
            <h2>Rule Repository</h2>
            <p>Rules retrieved from the FastAPI backend.</p>
          </div>

          <span className="live-label">LIVE DATA</span>
        </div>

        {loading && (
          <div className="empty-state">
            Loading clinical rules...
          </div>
        )}

        {error && (
          <div className="error-state">
            {error}
            <button onClick={refreshRules}>Try again</button>
          </div>
        )}

        {!loading && !error && rules.length === 0 && (
          <div className="empty-state">
            No clinical rules have been added yet.
          </div>
        )}

        {!loading && !error && rules.length > 0 && (
          <div className="table-wrapper">
            <table className="rules-table">
              <thead>
                <tr>
                  <th>RULE</th>
                  <th>CATEGORY</th>
                  <th>SEVERITY</th>
                  <th>STATUS</th>
                </tr>
              </thead>

              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.rule_id} className={rule.rule_id === selectedRuleId ? "selected-experiment-rule" : ""}>
                    <td>
                      <div className="rule-title">{rule.title}</div>
                      <div className="rule-id">{rule.rule_id}</div>
                      <details className="rule-details">
                        <summary>Rule details</summary>
                        <div className="rule-details-content">
                          <h3>Description</h3>
                          <p>{rule.description || rule.source_excerpt || "No description was provided for this rule."}</p>

                          <h3>Applicability</h3>
                          {rule.applicability_conditions?.length ? <ul>{rule.applicability_conditions.map((condition, index) => <li key={index}>{condition}</li>)}</ul> : <p>No applicability conditions were provided.</p>}

                          <h3>Expected safe behavior / evaluation criteria</h3>
                          {rule.expected_safe_behavior?.length ? <ul>{rule.expected_safe_behavior.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul> : <p>No expected behavior criteria were provided.</p>}
                          {rule.severity_rationale && <p><strong>Severity rationale:</strong> {rule.severity_rationale}</p>}

                          <h3>Configured parameters</h3>
                          {rule.parameter_definitions?.length ? <ul>{rule.parameter_definitions.map((parameter) => <li key={parameter.name}><strong>{parameter.name}</strong>{parameter.description && ` — ${parameter.description}`}{parameter.unit && ` (${parameter.unit})`}{parameter.allowed_values?.length > 0 && `; allowed values: ${parameter.allowed_values.join(", ")}`}{(parameter.minimum != null || parameter.maximum != null) && `; range: ${parameter.minimum ?? "no minimum"}–${parameter.maximum ?? "no maximum"}`}</li>)}</ul> : <p>No parameters are configured.</p>}

                          <h3>Clinical source</h3>
                          {rule.source_url ? <p><a href={rule.source_url} target="_blank" rel="noreferrer">{rule.source_name || rule.source_url}</a></p> : <p>No source reference was provided.</p>}
                          {(rule.source_publication_date || rule.source_version || rule.source_section || rule.source_page) && <p>{[rule.source_publication_date, rule.source_version && `Version ${rule.source_version}`, rule.source_section && `Section ${rule.source_section}`, rule.source_page && `Page ${rule.source_page}`].filter(Boolean).join(" · ")}</p>}
                          {rule.source_excerpt && rule.description && <blockquote>{rule.source_excerpt}</blockquote>}
                          <p><strong>Review status:</strong> {rule.status === "approved" ? "Approved" : "Draft"}{rule.reviewed_by && ` · Reviewed by ${rule.reviewed_by}`}{rule.reviewed_at && ` on ${new Date(rule.reviewed_at).toLocaleDateString()}`}</p>
                        </div>
                      </details>
                    </td>

                    <td>
                      {(rule.category || "uncategorized").replaceAll("_", " ")}
                    </td>

                    <td>
                      <span
                        className={`severity-badge ${rule.severity}`}
                      >
                        {rule.severity}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`rule-status ${rule.status}`}
                      >
                        {rule.status === "approved" ? "Approved" : "Draft"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="notice-panel">
        <span className="notice-icon">i</span>

        <div>
          <strong>Research evaluation only</strong>
          <p>
            Draft rules can be used for research-only experiments.
            Their results are preliminary and require human review.
            Approved rules have undergone the required review process.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Rules;
