export default function CategoryChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-semibold border transition ${
        active ? "bg-accent text-white border-accent" : "bg-surface text-ink-muted border-border hover:text-ink"
      }`}
    >
      {label}
    </button>
  );
}
