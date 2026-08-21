import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { apiJson, patchJson } from "../../api.js";

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

const CAMPOS = [
  ["comissaoPercentual", "Comissão do app (%)"],
  ["freteTaxaBase", "Taxa base do frete (R$)"],
  ["freteTaxaPorKm", "R$ por km"],
  ["freteTaxaPorKg", "R$ por kg"],
  ["freteTaxaPorM3", "R$ por m³"],
];

const CAMPOS_PLATAFORMA = [
  ["plataformaRazaoSocial", "Razão social da PLOC"],
  ["plataformaCnpj", "CNPJ da PLOC"],
  ["plataformaEndereco", "Endereço da PLOC"],
];

export default function AdminSettingsPage() {
  const [config, setConfig] = useState(null);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    apiJson("/admin-config").then(setConfig).catch(() => {});
  }, []);

  function update(field, value) {
    setConfig((c) => ({ ...c, [field]: value }));
    setSalvo(false);
  }

  async function salvar() {
    const atualizado = await patchJson("/admin-config", config);
    setConfig(atualizado);
    setSalvo(true);
  }

  if (!config) return <p className="text-ink-muted">Carregando...</p>;

  return (
    <div className="max-w-sm">
      <h2 className="text-lg font-bold text-ink mb-4">Comissão e frete</h2>
      <div className="space-y-3">
        {CAMPOS.map(([key, label]) => (
          <label key={key} className="block">
            <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
            <input
              type="number"
              step="0.01"
              className={inputClass}
              value={config[key]}
              onChange={(e) => update(key, Number(e.target.value))}
            />
          </label>
        ))}
      </div>

      <h2 className="text-lg font-bold text-ink mb-4 mt-8">Dados da PLOC (contrato com fornecedores)</h2>
      <p className="text-xs text-ink-muted mb-3">
        Usados no contrato que o fornecedor aceita ao se cadastrar. Enquanto não preenchidos, o contrato mostra um
        placeholder no lugar.
      </p>
      <div className="space-y-3">
        {CAMPOS_PLATAFORMA.map(([key, label]) => (
          <label key={key} className="block">
            <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
            <input className={inputClass} value={config[key] || ""} onChange={(e) => update(key, e.target.value)} />
          </label>
        ))}

        {salvo && (
          <p className="text-sm text-secondary flex items-center gap-1.5">
            <CheckCircle2 size={16} /> Salvo — vale para novas locações a partir de agora.
          </p>
        )}
        <button onClick={salvar} className="bg-accent text-white font-bold px-6 py-2.5 rounded-full">
          Salvar
        </button>
      </div>
    </div>
  );
}
