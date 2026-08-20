import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import DeliveryRadiusMap from "../../components/DeliveryRadiusMap.jsx";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

export default function VendorProfilePage({ vendedorId }) {
  const [form, setForm] = useState(null);
  const [endereco, setEndereco] = useState(null);
  const [raioEntregaKm, setRaioEntregaKm] = useState(null);
  const [repasses, setRepasses] = useState([]);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiJson("/vendedores/me")
      .then((v) => {
        setForm({ nomeFantasia: v.nomeFantasia, telefone: v.telefone, chavePix: v.chavePix || "" });
        setEndereco({ endereco: v.enderecoRetirada, lat: v.enderecoLat, lng: v.enderecoLng });
        setRaioEntregaKm(v.raioEntregaKm);
      })
      .catch(() => {});
    apiJson("/locacoes/vendedor/repasses").then(setRepasses).catch(() => {});
  }, [vendedorId]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSalvo(false);
  }

  async function salvar() {
    setErro("");
    if (!endereco?.lat) {
      setErro("Selecione o endereço de retirada na lista de sugestões.");
      return;
    }
    try {
      await apiJson(`/vendedores/${vendedorId}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...form,
          enderecoRetirada: endereco.endereco,
          enderecoRetiradaLat: endereco.lat,
          enderecoRetiradaLng: endereco.lng,
          raioEntregaKm,
        }),
        headers: { "Content-Type": "application/json" },
      });
      setSalvo(true);
    } catch (err) {
      setErro(err.message);
    }
  }

  if (!form) return <p className="text-ink-muted">Carregando...</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Meu perfil</h2>
        <div className="space-y-3 max-w-md">
          <label className="block">
            <span className="block text-sm font-semibold text-ink mb-1">Nome fantasia</span>
            <input className={inputClass} value={form.nomeFantasia} onChange={(e) => update("nomeFantasia", e.target.value)} />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-ink mb-1">Telefone</span>
            <input className={inputClass} value={form.telefone} onChange={(e) => update("telefone", e.target.value)} />
          </label>
          <AddressAutocomplete value={endereco} onSelect={setEndereco} label="Endereço de retirada" />
          <DeliveryRadiusMap origem={endereco} raioKm={raioEntregaKm} onChange={setRaioEntregaKm} />
          <label className="block">
            <span className="block text-sm font-semibold text-ink mb-1">Chave PIX para receber pagamentos</span>
            <input className={inputClass} value={form.chavePix} onChange={(e) => update("chavePix", e.target.value)} />
          </label>
          {erro && <p className="text-sm text-danger">{erro}</p>}
          {salvo && (
            <p className="text-sm text-secondary flex items-center gap-1.5">
              <CheckCircle2 size={16} /> Salvo.
            </p>
          )}
          <button onClick={salvar} className="bg-accent text-white font-bold px-6 py-2.5 rounded-full">
            Salvar
          </button>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Repasses</h2>
        {repasses.length === 0 ? (
          <p className="text-ink-muted text-sm">Nenhum repasse ainda.</p>
        ) : (
          <div className="space-y-2">
            {repasses.map((r) => (
              <div key={r.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3 text-sm">
                <span>Pedido #{r.pedidoId}</span>
                <span className="font-semibold">{formatMoney(r.valor)}</span>
                <span className={r.status === "liberado" ? "text-secondary" : "text-accent-dark"}>
                  {r.status === "liberado" ? "Liberado" : "Pendente"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
