export default function OtpInput({ value, onChange }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      placeholder="000000"
      className="w-full text-center text-2xl font-bold tracking-[0.5em] rounded-lg border border-border bg-surface py-3 text-ink focus:outline-none focus:ring-2 focus:ring-accent"
    />
  );
}
