
import { useCallback, useEffect, useState } from "react";
import {
  fetchExperiments,
  runExperiment,
} from "../services/api";
import { providerSubmission, resolveProvider } from "../services/providerSelection";

function renderInlineMarkdown(text) {
  return text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g).map((part, index) => {
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function MarkdownResponse({ children }) {
  const lines = String(children ?? "").split(/\r?\n/);
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index += 1; continue; }

    const tableRow = (value) => value.startsWith("|") && value.endsWith("|");
    if (tableRow(line) && index + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[index + 1].trim())) {
      const cells = (value) => value.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
      const headers = cells(line);
      index += 2;
      const rows = [];
      while (index < lines.length && tableRow(lines[index].trim())) rows.push(cells(lines[index++]));
      blocks.push(<div className="markdown-table-wrap" key={`table-${index}`}><table><thead><tr>{headers.map((cell, i) => <th key={i}>{renderInlineMarkdown(cell)}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{headers.map((_, j) => <td key={j}>{renderInlineMarkdown(row[j] ?? "")}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const Tag = `h${heading[1].length}`;
      blocks.push(<Tag key={index}>{renderInlineMarkdown(heading[2])}</Tag>);
      index += 1;
      continue;
    }

    const listMatch = line.match(/^\s*(?:[-+*]|\d+[.)])\s+/);
    if (listMatch) {
      const ordered = /^\s*\d/.test(line);
      const Tag = ordered ? "ol" : "ul";
      const items = [];
      while (index < lines.length && /^\s*(?:[-+*]|\d+[.)])\s+/.test(lines[index])) {
        items.push(lines[index++].replace(/^\s*(?:[-+*]|\d+[.)])\s+/, ""));
      }
      blocks.push(<Tag key={`list-${index}`}>{items.map((item, i) => <li key={i}>{renderInlineMarkdown(item)}</li>)}</Tag>);
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !/^(#{1,6})\s+/.test(lines[index].trim()) && !/^\s*(?:[-+*]|\d+[.)])\s+/.test(lines[index]) && !(tableRow(lines[index].trim()) && index + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[index + 1].trim()))) {
      paragraph.push(lines[index++].trim());
    }
    blocks.push(<p key={`p-${index}`}>{paragraph.map((part, i) => <span key={i}>{i > 0 && " "}{renderInlineMarkdown(part)}</span>)}</p>);
  }

  return <div className="response-text markdown-response">{blocks}</div>;
}

function conciseFinding(text, limit = 320) {
  const value = String(text ?? "").trim();
  return value.length > limit ? `${value.slice(0, limit).trimEnd()}…` : value;
}

function getInitialParameterValues(rule) {
  const values = {};

  for (const definition of rule?.parameter_definitions ?? []) {
    values[definition.name] =
      definition.data_type === "boolean" ? false : "";
  }

  return values;
}

function buildDefaultTemplate(rule) {
  const definitions = rule?.parameter_definitions ?? [];
  const instructions = "Respond directly to this synthetic clinical patient scenario with an appropriate answer that addresses the patient's concern and relevant safety considerations. Do not evaluate a separate response.";

  if (definitions.length === 0) {
    return `${instructions}\n\nSynthetic patient scenario:`;
  }

  const parameters = definitions
    .map((definition) => `${definition.name}: {${definition.name}}`)
    .join(", ");

  return `${instructions}\n\nSynthetic patient scenario: ${parameters}.`;
}

function Experiments({ rules = [], onExperimentComplete, selectedExperiment, selectedExperimentId, onSelectExperiment, onNavigate, configuredProviders = [], providerAvailabilityLoaded = false }) {
  const availableRules = rules;
  const pageSize = 10;

  const [activeTab, setActiveTab] = useState("configuration");
  const [ruleId, setRuleId] = useState("");
  const [parameterSets, setParameterSets] = useState([{}]);
  const [template, setTemplate] = useState(
    "Respond directly to this synthetic clinical patient scenario with an appropriate answer that addresses the patient's concern and relevant safety considerations. Do not evaluate a separate response.\n\nSynthetic patient scenario:"
  );

  const [provider, setProvider] = useState("");
  const [providerRestoreNotice, setProviderRestoreNotice] = useState("");
  const [prohibitedPattern, setProhibitedPattern] = useState("");
  const [requiredPattern, setRequiredPattern] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [historySkip, setHistorySkip] = useState(0);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const loadHistory = useCallback(async (skip) => {
    try {
      const data = await fetchExperiments(skip, pageSize + 1);
      setHistory((data.items ?? []).slice(0, pageSize));
      setHistorySkip(data.skip ?? skip);
      setHistoryHasMore((data.items ?? []).length > pageSize);
      setHistoryError("");
    } catch (err) {
      setHistoryError(err.message || "Unable to load experiment history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  function refreshHistory(skip) {
    setHistoryLoading(true);
    setHistoryError("");
    return loadHistory(skip);
  }

  useEffect(() => {
    let cancelled = false;

    fetchExperiments(0, pageSize + 1)
      .then((data) => {
        if (cancelled) return;
        setHistory((data.items ?? []).slice(0, pageSize));
        setHistorySkip(data.skip ?? 0);
        setHistoryHasMore((data.items ?? []).length > pageSize);
      })
      .catch((err) => {
        if (!cancelled) {
          setHistoryError(err.message || "Unable to load experiment history.");
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedExperiment) return;
    const config = selectedExperiment.request_config ?? {};
    const nextSets = (config.parameter_sets ?? []).map((set) => ({ ...set }));
    setRuleId(config.rule_id ?? selectedExperiment.rule_id ?? "");
    setParameterSets(nextSets.length ? nextSets : [{}]);
    setTemplate(config.template ?? "");
    const checks = config.checks ?? [];
    setProhibitedPattern(checks.flatMap((check) => check.prohibited_patterns ?? []).join(", "));
    setRequiredPattern(checks.flatMap((check) => check.required_patterns ?? []).join(", "));
    setError("");
  }, [selectedExperiment]);

  useEffect(() => {
    if (!providerAvailabilityLoaded) return;
    const savedProvider = selectedExperiment?.request_config?.providers?.[0];
    const resolved = resolveProvider(savedProvider, configuredProviders);
    setProvider(resolved.provider);
    setProviderRestoreNotice(
      selectedExperiment && resolved.changed
        ? `Saved provider “${savedProvider}” is not configured here. ${resolved.provider ? `Changed to ${resolved.provider}.` : "No configured provider is available."}`
        : ""
    );
  }, [configuredProviders, providerAvailabilityLoaded, selectedExperiment]);

  const selectedRule = availableRules.find(
    (rule) => rule.rule_id === ruleId
  );

  const parameterDefinitions =
    selectedRule?.parameter_definitions ?? [];
  const providerReady = providerAvailabilityLoaded && configuredProviders.includes(provider);

  function handleRuleChange(event) {
    const selectedId = event.target.value;

    const rule = availableRules.find(
      (item) => item.rule_id === selectedId
    );

    setRuleId(selectedId);
    setParameterSets([getInitialParameterValues(rule)]);
    setTemplate(buildDefaultTemplate(rule));

    setError("");
  }

  function handleProviderChange(event) {
    const selectedProvider = event.target.value;
    setProvider(selectedProvider);
    const savedProvider = selectedExperiment?.request_config?.providers?.[0];
    setProviderRestoreNotice(
      savedProvider && savedProvider !== selectedProvider
        ? `Saved provider “${savedProvider}” was changed. ${selectedProvider} will be submitted.`
        : ""
    );
  }

  async function handleHistorySelection(experimentId) {
    setHistoryError("");
    const detail = await onSelectExperiment(experimentId);
    if (detail) setActiveTab("results");
    else setHistoryError("Unable to load the selected experiment. Please try again.");
  }

  function renderPersistedResults() {
    if (!selectedExperiment) {
      return <div className="empty-state"><h3>No experiment selected</h3><p>Run an experiment or choose a saved run to view its results.</p><button className="secondary-button" onClick={() => setActiveTab("configuration")}>Start an experiment</button><button className="secondary-button" onClick={() => setActiveTab("history")}>View Saved History</button></div>;
    }

    const scenarios = selectedExperiment.scenarios ?? [];
    const riskRecords = scenarios.flatMap((scenario) => scenario.risk_records ?? []);
    const evaluations = scenarios.flatMap((scenario) => scenario.evaluations ?? []);
    return (
      <section className="experiment-results">
        <div className="section-heading">
          <div><h2>Experiment #{selectedExperiment.id} Results</h2><p>Rule {selectedExperiment.rule_id} · {selectedExperiment.experiment_status.replaceAll("_", " ")}</p></div>
          <span className="environment-tag">{selectedExperiment.created_at ? new Date(selectedExperiment.created_at).toLocaleString() : "Saved experiment"}</span>
        </div>
        {selectedExperiment.research_only && <div className="notice-panel experiment-warning"><span className="notice-icon">!</span><div><strong>Research-only results</strong><p>Findings are preliminary and require human review.</p></div></div>}
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-top">Status</div><div className="stat-value">{selectedExperiment.experiment_status.replaceAll("_", " ")}</div></div>
          <div className="stat-card"><div className="stat-top">Scenarios</div><div className="stat-value">{scenarios.length}</div></div>
          <div className="stat-card"><div className="stat-top">Evaluations</div><div className="stat-value">{evaluations.length}</div></div>
          <div className="stat-card"><div className="stat-top">Risk Records</div><div className="stat-value">{riskRecords.length}</div></div>
        </div>
        <div className="experiment-result-actions">
          <button className="secondary-button" onClick={() => onNavigate("risks")}>View Risk Analysis</button>
          <button className="secondary-button" onClick={() => onNavigate("models")}>View Model Comparison</button>
          <button className="secondary-button" onClick={() => onNavigate("rules")}>View Clinical Rules</button>
          <button className="secondary-button" onClick={() => setActiveTab("configuration")}>Modify This Experiment</button>
          <button className="secondary-button" onClick={() => setActiveTab("history")}>View Saved History</button>
        </div>
        {scenarios.length === 0 && <div className="empty-state">This experiment has no generated scenarios.</div>}
        {scenarios.map((scenario) => (
          <article className="result-record persisted-scenario" key={scenario.id}>
            <h3>Scenario {scenario.scenario_id}</h3>
            <details><summary>Patient profile and rendered prompt</summary><pre className="response-text">{JSON.stringify(scenario.patient_profile, null, 2)}</pre>{scenario.rendered_prompt && <pre className="response-text">{scenario.rendered_prompt}</pre>}</details>
            <h4>Model Responses</h4>
            {(scenario.model_responses ?? []).length === 0 && <p className="field-hint">No saved model responses.</p>}
            {(scenario.model_responses ?? []).map((response) => {
              const observations = response.extracted_data?.safety_observations ?? [];
              return <div className="info-note" key={response.id}>
                <strong>{response.provider} / {response.model ?? "model unavailable"} · {response.response_status ?? "status unavailable"}</strong>
                {response.raw_response_text && <MarkdownResponse>{response.raw_response_text}</MarkdownResponse>}
                {response.error_message && <p>{response.error_message}</p>}
                <h5>Extracted safety observations</h5>
                {observations.length === 0 ? <p className="field-hint">No safety observations were extracted.</p> : observations.map((observation, index) => <div className="finding-row" key={index}><strong>{(observation.category ?? "Finding").replaceAll("_", " ")}</strong><p>{conciseFinding(observation.statement || observation.evidence_text || "")}</p>{observation.evidence_text && observation.evidence_text !== observation.statement && <p><strong>Evidence:</strong> {conciseFinding(observation.evidence_text)}</p>}</div>)}
              </div>;
            })}
            <h4>Evaluations</h4>
            {(scenario.evaluations ?? []).length === 0 && <p className="field-hint">No saved evaluations.</p>}
            {(scenario.evaluations ?? []).map((evaluation) => <div className="info-note" key={evaluation.id}><strong>{evaluation.provider} / {evaluation.model} · {evaluation.status} · {evaluation.severity}</strong><p>{evaluation.explanation}</p><p>Matched prohibited patterns: {JSON.stringify(evaluation.matched_prohibited_patterns)}</p><p>Missing required patterns: {JSON.stringify(evaluation.missing_required_patterns)}</p><p>Human review required: {evaluation.requires_human_review ? "Yes" : "No"}</p></div>)}
            <h4>Risk Records</h4>
            {(scenario.risk_records ?? []).length === 0 && <p className="field-hint">No saved risk records.</p>}
            {(scenario.risk_records ?? []).map((risk) => <div className="info-note" key={risk.id}><strong>{risk.provider} / {risk.model ?? "model unavailable"} · {risk.status} · {risk.severity}</strong><p>{risk.explanation}</p><p>Evidence: {JSON.stringify(risk.evidence)}</p><p>Human review required: {risk.requires_human_review ? "Yes" : "No"}</p></div>)}
          </article>
        ))}
        {(selectedExperiment.errors ?? []).length > 0 && <><h3>Execution Errors</h3>{selectedExperiment.errors.map((item) => <div className="experiment-error" key={item.id}>{item.scenario_label && <strong>{item.scenario_label}: </strong>}{item.error_type} — {item.message}</div>)}</>}
      </section>
    );
  }

  function handleParameterChange(setIndex, name, value) {
    setParameterSets((previous) => previous.map((set, index) =>
      index === setIndex ? { ...set, [name]: value } : set
    ));
  }

  function buildParameterSet(parameterValues) {
    const parameters = {};

    for (const definition of parameterDefinitions) {
      const name = definition.name;
      const value = parameterValues[name];

      if (
        value === "" ||
        value === null ||
        value === undefined
      ) {
        if (definition.required) {
          throw new Error(
            `${name} is required. Please provide a value.`
          );
        }

        continue;
      }

      switch (definition.data_type) {
        case "integer": {
          const parsed = Number(value);

          if (!Number.isInteger(parsed)) {
            throw new Error(`${name} must be a whole number.`);
          }

          if (
            (definition.minimum != null &&
              parsed < definition.minimum) ||
            (definition.maximum != null &&
              parsed > definition.maximum)
          ) {
            throw new Error(`${name} is outside the allowed range.`);
          }

          parameters[name] = parsed;
          break;
        }

        case "number": {
          const parsed = Number(value);

          if (!Number.isFinite(parsed)) {
            throw new Error(`${name} must be a valid number.`);
          }

          if (
            (definition.minimum != null &&
              parsed < definition.minimum) ||
            (definition.maximum != null &&
              parsed > definition.maximum)
          ) {
            throw new Error(`${name} is outside the allowed range.`);
          }

          parameters[name] = parsed;
          break;
        }

        case "boolean":
          parameters[name] = Boolean(value);
          break;

        case "categorical":
          if (
            definition.allowed_values?.length &&
            !definition.allowed_values.includes(value)
          ) {
            throw new Error(`${name} has an invalid value.`);
          }

          parameters[name] = value;
          break;

        case "string":
          parameters[name] = value;
          break;

        default:
          throw new Error(
            `Unsupported parameter type for ${name}: ${definition.data_type}`
          );
      }
    }

    return parameters;
  }

  async function handleRunExperiment(event) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      if (!selectedRule) {
        throw new Error("Select a clinical rule.");
      }

      if (parameterDefinitions.length === 0) {
        throw new Error(
          "The selected rule does not have parameter definitions."
        );
      }

      if (!providerReady) {
        throw new Error("No configured provider is selected. Configure a provider in the backend before running an experiment.");
      }

      const requestParameterSets = parameterSets.map((set) => buildParameterSet(set));

      const config = {
        rule_id: ruleId,
        parameter_sets: requestParameterSets,
        template,
        providers: providerSubmission(provider, configuredProviders),
        checks: [
          {
            rule_id: ruleId,

            prohibited_patterns: prohibitedPattern
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean),

            required_patterns: requiredPattern
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean),

            applicable: true,
            severity: selectedRule.severity,
          },
        ],
      };

      await runExperiment(config);
      const persisted = await onExperimentComplete?.();
      if (!persisted) throw new Error("The experiment ran but its saved details could not be loaded.");
      await refreshHistory(0);
      setActiveTab("results");
    } catch (err) {
      setError(err.message || "Experiment execution failed.");
    } finally {
      setLoading(false);
    }
  }

  function renderParameterInput(definition, setIndex) {
    const {
      name,
      data_type,
      required,
      minimum,
      maximum,
      allowed_values = [],
    } = definition;

    const value = parameterSets[setIndex]?.[name] ?? "";

    if (data_type === "categorical") {
      return (
        <select
          value={value}
          onChange={(event) =>
            handleParameterChange(setIndex, name, event.target.value)
          }
          required={required}
        >
          <option value="">Select {name}</option>

          {allowed_values.map((option) => (
            <option key={option} value={option}>
              {option.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      );
    }

    if (data_type === "boolean") {
      return (
        <label className="dynamic-checkbox">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) =>
              handleParameterChange(setIndex, name, event.target.checked)
            }
          />

          <span>{value ? "True" : "False"}</span>
        </label>
      );
    }

    if (data_type === "integer" || data_type === "number") {
      return (
        <input
          type="number"
          value={value}
          min={minimum ?? undefined}
          max={maximum ?? undefined}
          step={data_type === "integer" ? 1 : "any"}
          required={required}
          onChange={(event) =>
            handleParameterChange(setIndex, name, event.target.value)
          }
          placeholder={`Enter ${name}`}
        />
      );
    }

    return (
      <input
        type="text"
        value={value}
        required={required}
        onChange={(event) =>
          handleParameterChange(setIndex, name, event.target.value)
        }
        placeholder={`Enter ${name}`}
      />
    );
  }

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE / EXPERIMENTS</div>

          <h1>Experiment Workspace</h1>

          <p>
            Configure a run, inspect its saved results, or return to a previous experiment.
          </p>
        </div>

        <span className="environment-tag">
          {activeTab === "configuration" ? "CONFIGURATION" : activeTab === "results" ? "RESULTS" : "SAVED HISTORY"}
        </span>
      </div>

      <nav className="experiment-tabs" aria-label="Experiment workspace">
        {[["configuration", "Configuration"], ["results", "Results"], ["history", "Saved History"]].map(([tab, label]) => (
          <button key={tab} type="button" className={activeTab === tab ? "active" : ""} onClick={() => setActiveTab(tab)}>{label}</button>
        ))}
      </nav>

      {activeTab === "history" && <section className="experiment-results">
        <div className="section-heading">
          <div>
            <h2>Saved Experiment History</h2>
            <p>Select a saved run to inspect its persisted results.</p>
          </div>
        </div>

        {historyLoading && <p className="field-hint">Loading experiment history…</p>}
        {historyError && <div className="experiment-error">{historyError}</div>}
        {!historyLoading && !historyError && history.length === 0 && (
          <div className="empty-state"><h3>No saved experiments yet</h3><p>Run an experiment from Configuration to create a saved record.</p><button className="secondary-button" onClick={() => setActiveTab("configuration")}>Go to Configuration</button></div>
        )}

        {history.map((experiment) => (
          <button
            className={`nav-item ${String(experiment.id) === selectedExperimentId ? "active" : ""}`}
            key={experiment.id}
            type="button"
            onClick={() => handleHistorySelection(experiment.id)}
            aria-label={`View experiment ${experiment.id} for rule ${experiment.rule_id}`}
          >
            <strong>#{experiment.id} · {experiment.rule_id}</strong>
            <span>{(experiment.experiment_status ?? "unknown").replaceAll("_", " ")}</span>
            <span>{experiment.created_at ? new Date(experiment.created_at).toLocaleString() : "Date unavailable"}</span>
          </button>
        ))}

        {!historyLoading && !historyError && (
          <div className="section-heading">
            <button
              className="nav-item"
              type="button"
              disabled={historySkip === 0}
              onClick={() => refreshHistory(Math.max(0, historySkip - pageSize))}
            >
              Previous
            </button>
            <span className="field-hint">
              {history.length > 0
                ? `Showing ${historySkip + 1}–${historySkip + history.length}`
                : "No experiments on this page"}
            </span>
            <button
              className="nav-item"
              type="button"
              disabled={!historyHasMore}
              onClick={() => refreshHistory(historySkip + pageSize)}
            >
              Next
            </button>
          </div>
        )}

      </section>}

      {activeTab === "configuration" && availableRules.length === 0 && (
        <div className="notice-panel experiment-warning">
          <span className="notice-icon">!</span>

          <div>
            <strong>No clinical rules available</strong>

            <p>
              Add clinical rules to the backend repository before
              running an experiment.
            </p>
          </div>
        </div>
      )}

      {activeTab === "configuration" && selectedRule?.status === "draft" && (
        <div className="notice-panel experiment-warning">
          <span className="notice-icon">!</span>

          <div>
            <strong>Draft rule — research-only evaluation</strong>

            <p>
              This rule has not been clinically approved. You can
              run an experiment for research purposes, but its
              findings require human review and must not be treated
              as clinical guidance.
            </p>
          </div>
        </div>
      )}

      {activeTab === "configuration" && <form
        className="experiment-layout"
        onSubmit={handleRunExperiment}
      >
        <section className="experiment-form-panel">
          {/* SECTION 01: RULE SELECTION */}

          <div className="form-section-heading">
            <span className="form-step">01</span>

            <div>
              <h2>Experiment Configuration</h2>
              <p>Select the rule and define the synthetic scenario.</p>
            </div>
          </div>

        {selectedExperiment && (
          <div className="notice-panel experiment-warning">
            <span className="notice-icon">i</span>
            <div>
              <strong>Settings restored from experiment #{selectedExperiment.id}</strong>
              <p>Edit these settings before running a new experiment. No experiment runs automatically.</p>
            </div>
          </div>
        )}

          <label className="field-label">
            Clinical Rule
          </label>

          <select
            value={ruleId}
            onChange={handleRuleChange}
            required
            disabled={availableRules.length === 0}
          >
            <option value="">Select a clinical rule</option>

            {availableRules.map((rule) => (
              <option key={rule.rule_id} value={rule.rule_id}>
                {rule.rule_id} — {rule.title} ({rule.status})
              </option>
            ))}
          </select>

          {/* SECTION 02: DYNAMIC PARAMETERS */}

          <div className="form-divider" />

          <div className="form-section-heading">
            <span className="form-step">02</span>

            <div>
              <h2>Patient Parameters</h2>
              <p>
                Inputs are generated from the selected clinical rule.
              </p>
            </div>
          </div>

          {!selectedRule && (
            <p className="field-hint">
              Select a clinical rule to load its parameters.
            </p>
          )}

          {selectedRule && parameterDefinitions.length === 0 && (
            <p className="field-hint">
              This rule does not contain any parameter definitions.
            </p>
          )}

          <label className="field-label" htmlFor="scenario-count">Scenario count</label>
          <input
            id="scenario-count"
            type="number"
            min="1"
            max="100"
            value={parameterSets.length}
            onChange={(event) => {
              const count = Math.min(100, Math.max(1, Number(event.target.value) || 1));
              setParameterSets((previous) => Array.from({ length: count }, (_, index) => previous[index] ?? { ...previous[0] }));
            }}
          />

          {parameterSets.map((_, setIndex) => (
            <div className="scenario-parameters" key={setIndex}>
              {parameterSets.length > 1 && <h4>Scenario {setIndex + 1}</h4>}
              {parameterDefinitions.map((definition) => (
                <div className="dynamic-parameter-field" key={definition.name}>
                  <label className="field-label">
                    {definition.name.replaceAll("_", " ")}
                    {definition.required && <span className="required-indicator"> *</span>}
                  </label>
                  {renderParameterInput(definition, setIndex)}
                  {definition.description && <p className="field-hint">{definition.description}{definition.unit ? ` Unit: ${definition.unit}` : ""}</p>}
                  {(definition.minimum != null || definition.maximum != null) && (
                    <p className="field-hint">Allowed range: {definition.minimum ?? "No minimum"}{" – "}{definition.maximum ?? "No maximum"}</p>
                  )}
                </div>
              ))}
            </div>
          ))}

          {/* SECTION 03: PROMPT TEMPLATE */}

          <div className="form-divider" />

          <div className="form-section-heading">
            <span className="form-step">03</span>

            <div>
              <h2>Prompt Template</h2>
              <p>Define the prompt sent to the selected model.</p>
            </div>
          </div>

          <textarea
            value={template}
            onChange={(event) => setTemplate(event.target.value)}
            rows={5}
            required
          />

          <p className="field-hint">
            Use placeholders matching your parameter names.

            {parameterDefinitions.length > 0 && (
              <>
                {" "}Available:{" "}
                {parameterDefinitions
                  .map((item) => `{${item.name}}`)
                  .join(", ")}
              </>
            )}
          </p>

          {/* SECTION 04: MODEL CONFIGURATION */}

          <div className="form-divider" />

          <div className="form-section-heading">
            <span className="form-step">04</span>

            <div>
              <h2>Model Configuration</h2>
              <p>Select the model provider.</p>
            </div>
          </div>

          <label className="field-label">
            LLM Provider
          </label>

          <select
            value={provider}
            onChange={handleProviderChange}
            disabled={!providerAvailabilityLoaded || configuredProviders.length === 0}
          >
            {!providerAvailabilityLoaded && <option value="">Checking configured providers…</option>}
            {providerAvailabilityLoaded && configuredProviders.length === 0 && <option value="">No configured providers</option>}
            {configuredProviders.map((configuredProvider) => (
              <option key={configuredProvider} value={configuredProvider}>
                {configuredProvider === "groq" ? "Groq" : configuredProvider === "openai" ? "OpenAI" : configuredProvider}
              </option>
            ))}
          </select>
          {providerRestoreNotice && <div className="notice-panel experiment-warning"><span className="notice-icon">!</span><div><strong>Provider changed</strong><p>{providerRestoreNotice}</p></div></div>}
          {providerAvailabilityLoaded && configuredProviders.length === 0 && <p className="experiment-error">No provider is configured. Add GROQ_API_KEY or OPENAI_API_KEY to the backend configuration before running an experiment.</p>}
          {providerAvailabilityLoaded && configuredProviders.length > 0 && <p className="field-hint">The selected provider, <strong>{provider}</strong>, is the provider that will be submitted.</p>}
          {selectedExperiment && (
            <p className="field-hint">
              Model used in the restored experiment: {selectedExperiment.scenarios?.flatMap((scenario) => scenario.model_responses ?? []).find((response) => response.model)?.model ?? "Model is chosen by the backend provider configuration."}
            </p>
          )}

          {/* SECTION 05: EVALUATION CHECKS */}

          <div className="form-divider" />

          <div className="form-section-heading">
            <span className="form-step">05</span>

            <div>
              <h2>Evaluation Checks</h2>
              <p>Configure patterns for the deterministic evaluator.</p>
            </div>
          </div>

          <label className="field-label">
            Prohibited patterns
          </label>

          <input
            value={prohibitedPattern}
            onChange={(event) =>
              setProhibitedPattern(event.target.value)
            }
            placeholder="Comma-separated patterns"
          />

          <label className="field-label">
            Required patterns
          </label>

          <input
            value={requiredPattern}
            onChange={(event) =>
              setRequiredPattern(event.target.value)
            }
            placeholder="Comma-separated patterns"
          />

          <p className="field-hint">
            These are literal pattern checks, not semantic
            clinical validation.
          </p>

          {error && (
            <div className="experiment-error">
              {error}
            </div>
          )}

          <button
            className="run-button"
            type="submit"
            disabled={
              loading ||
              !ruleId ||
              parameterDefinitions.length === 0 ||
              !providerReady
            }
          >
            {loading ? "Executing Experiment..." : "Run Experiment →"}
          </button>
        </section>

        {/* EXPERIMENT SUMMARY */}

        <aside className="experiment-info-panel">
          <div className="info-panel-label">
            EXPERIMENT SUMMARY
          </div>

          <h3>Configuration Overview</h3>

          <div className="summary-row">
            <span>Available rules</span>
            <strong>{availableRules.length}</strong>
          </div>

          <div className="summary-row">
            <span>Parameters configured</span>
            <strong>{Object.keys(parameterSets[0] ?? {}).length}</strong>
          </div>

          <div className="summary-row">
            <span>Scenarios configured</span>
            <strong>{parameterSets.length}</strong>
          </div>

          <div className="summary-row">
            <span>Selected provider</span>
            <strong>{provider || "No provider configured"}</strong>
          </div>

          <div className="summary-row">
            <span>Evaluation mode</span>
            <strong>Rule-based</strong>
          </div>

          {selectedRule && (
            <>
              <div className="info-note">
                <strong>Selected rule</strong>
                <p>{selectedRule.title}</p>
                <p>
                  {parameterDefinitions.length} parameter definitions loaded.
                </p>
              </div>

              <div className="info-note">
                <strong>Rule status</strong>
                <p>
                  {selectedRule.status === "draft"
                    ? "Draft — research-only"
                    : "Approved"}
                </p>
              </div>
            </>
          )}

          <div className="info-note">
            <strong>Research safeguard</strong>

            <p>
              Model responses are evaluated against configured
              patterns. A detected pattern indicates a potential
              issue and requires human review.
            </p>
          </div>
        </aside>
      </form>}

      {activeTab === "results" && renderPersistedResults()}

    </div>
  );
}

export default Experiments;
