import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import VehicleIcon, { VEICULOS } from "../../components/VehicleIcon.jsx";
import { apiJson, patchJson } from "../../api.js";

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

const CAMPOS = [
  ["comissaoPercentual", "Comissão do app (%)"],
  ["freteTaxaBase", "Taxa base do frete (R$)"],
  ["freteTaxaPorKm", "R$ por km"],
  ["freteTaxaPorKg", "R$ por kg"],
  ["freteTaxaPorM3", "R$ por m³"],
  ["freteComissaoPercentual", "% da PLOC sobre o frete (o resto vai para quem entrega)"],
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

  function updateCapacidade(veiculo, campo, valor) {
    setConfig((c) => ({
      ...c,
      veiculosCapacidade: { ...c.veiculosCapacidade, [veiculo]: { ...c.veiculosCapacidade[veiculo], [campo]: Number(valor) } },
    }));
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

      <h2 className="text-lg font-bold text-ink mb-1 mt-8">Recebimento: Mercado Pago ou Asaas</h2>
      <p className="text-xs text-ink-muted mb-3">
        O PLOC escolhe sozinho por onde cobrar cada pagamento: a partir destes valores vai pelo Asaas (taxa fixa por PIX;
        cartão pago na página do Asaas), abaixo pelo Mercado Pago (taxa em %). Use 0 para mandar tudo pelo Asaas.
      </p>
      <div className="space-y-3">
        {[
          ["asaasPixAPartirDe", "PIX pelo Asaas a partir de (R$)"],
          ["asaasCartaoAPartirDe", "Cartão pelo Asaas a partir de (R$)"],
        ].map(([key, label]) => (
          <label key={key} className="block">
            <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
            <input type="number" step="0.01" min="0" className={inputClass} value={config[key] ?? ""} onChange={(e) => update(key, Number(e.target.value))} />
          </label>
        ))}
      </div>

      <h2 className="text-lg font-bold text-ink mb-1 mt-8">Capacidade dos veículos de entrega</h2>
      <p className="text-xs text-ink-muted mb-3">
        O pedido vai para o menor veículo que comporta o peso e o volume somados do carrinho — e para todos os maiores.
      </p>
      <div className="space-y-2">
        {VEICULOS.map(({ valor, rotulo }) => (
          <div key={valor} className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <VehicleIcon veiculo={valor} size={18} /> {rotulo}
            </span>
            <label className="text-xs text-ink-muted">
              até kg
              <input type="number" step="0.1" className={inputClass} value={config.veiculosCapacidade?.[valor]?.pesoKg ?? ""} onChange={(e) => updateCapacidade(valor, "pesoKg", e.target.value)} />
            </label>
            <label className="text-xs text-ink-muted">
              até m³
              <input type="number" step="0.01" className={inputClass} value={config.veiculosCapacidade?.[valor]?.volumeM3 ?? ""} onChange={(e) => updateCapacidade(valor, "volumeM3", e.target.value)} />
            </label>
          </div>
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
