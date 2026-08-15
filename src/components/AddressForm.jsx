export default function AddressForm({ value, onChange, label = "Endereço de entrega" }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Rua, número, bairro, cidade - UF"
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent"
      />
      <span className="block text-xs text-ink-muted mt-1">
        Digite o endereço completo — usamos ele só para calcular o frete.
      </span>
    </label>
  );
}
