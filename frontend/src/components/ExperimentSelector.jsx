function ExperimentSelector({ experiments, experiment, selectedExperimentId, onSelectExperiment, loading, error }) {
  const options = experiment && !experiments.some((item) => String(item.id) === String(experiment.id))
    ? [experiment, ...experiments]
    : experiments;
  return (
    <div className="experiment-selector">
      <label className="field-label" htmlFor="saved-experiment">Saved experiment</label>
      <select
        id="saved-experiment"
        value={selectedExperimentId}
        onChange={(event) => onSelectExperiment(event.target.value)}
        disabled={loading || options.length === 0}
      >
        {options.length === 0 && <option value="">No saved experiments</option>}
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            #{item.id} · {item.rule_id} · {new Date(item.created_at).toLocaleString()}
          </option>
        ))}
      </select>
      {error && <p className="field-hint">{error}</p>}
    </div>
  );
}

export default ExperimentSelector;
