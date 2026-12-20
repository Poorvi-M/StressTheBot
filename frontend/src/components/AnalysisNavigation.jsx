const PAGE_LABELS = {
  experiments: "Experiments",
  rules: "Clinical Rules",
  risks: "Risk Analysis",
  models: "Model Comparison",
  dashboard: "Overview",
};

function AnalysisNavigation({ pages, onNavigate }) {
  return (
    <nav className="analysis-navigation" aria-label="Analysis navigation">
      {pages.map((page) => (
        <button key={page} type="button" onClick={() => onNavigate(page)}>
          {PAGE_LABELS[page]}
        </button>
      ))}
    </nav>
  );
}

export default AnalysisNavigation;
