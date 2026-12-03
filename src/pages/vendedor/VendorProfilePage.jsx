import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { apiJson, formatMoney, DIAS_SEMANA, horarioFuncionamentoPadrao } from "../../api.js";
import AddressAutocomplete from "../../components/AddressAutocomplete.jsx";
import DeliveryRadiusMap from "../../components/DeliveryRadiusMap.jsx";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-accent";

const TIPOS_CHAVE_PIX = [
  { value: "", label: "Selecione..." },
  { value: "CPF", label: "CPF" },
  { value: "CNPJ", label: "CNPJ" },
  { value: "EMAIL", label: "E-mail" },
  { value: "TELEFONE", label: "Telefone" },
  { value: "ALEATORIA", label: "Chave aleatória" },
];

const REPASSE_STATUS_LABEL = {
  pendente: { texto: "Pendente", classe: "text-accent-dark" },
  processando: { texto: "Processando", classe: "text-accent-dark" },
  liberado: { texto: "Liberado", classe: "text-secondary" },
  falhou: { texto: "Falhou — contate o suporte", classe: "text-danger" },
  retido_disputa: { texto: "Retido (disputa)", classe: "text-danger" },
};

export default function VendorProfilePage({ vendedorId }) {
  const [form, setForm] = useState(null);
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [endereco, setEndereco] = useState(null);
  const [raioEntregaKm, setRaioEntregaKm] = useState(null);
  const [horarioFuncionamento, setHorarioFuncionamento] = useState(null);
  const [repasses, setRepasses] = useState([]);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiJson("/vendedores/me")
      .then((v) => {
        setForm({ nomeFantasia: v.nomeFantasia, telefone: v.telefone, chavePix: v.chavePix || "", chavePixTipo: v.chavePixTipo || "" });
        setCpfCnpj(v.cpfCnpj || "");
        setEndereco({ endereco: v.enderecoRetirada, lat: v.enderecoLat, lng: v.enderecoLng, bairro: v.enderecoBairro });
        setRaioEntregaKm(v.raioEntregaKm);
        setHorarioFuncionamento(v.horarioFuncionamento || horarioFuncionamentoPadrao());
      })
      .catch(() => {});
    apiJson("/locacoes/vendedor/repasses").then(setRepasses).catch(() => {});
  }, [vendedorId]);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSalvo(false);
  }

  function updateHorarioDia(indice, campo, valor) {
    setHorarioFuncionamento((h) => h.map((d, i) => (i === indice ? { ...d, [campo]: valor } : d)));
    setSalvo(false);
  }

  async function salvar() {
    setErro("");
    if (!endereco?.lat) {
      setErro("Selecione o endereço de retirada na lista de sugestões.");
      return;
    }
    const horaInvalido = horarioFuncionamento.some((d) => d.ativo && d.inicio >= d.fim);
    if (horaInvalido) {
      setErro("Em cada dia ativo, o horário de início precisa ser antes do horário de fim.");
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
          enderecoRetiradaBairro: endereco.bairro,
          raioEntregaKm,
          horarioFuncionamento,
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
          <div>
            <span className="block text-sm font-semibold text-ink mb-1">CPF/CNPJ</span>
            <p className={`${inputClass} bg-bg text-ink-muted`}>{cpfCnpj || "—"}</p>
            <p className="text-xs text-ink-muted mt-1">Para alterar, fale com a PLOC.</p>
          </div>
          <label className="block">
            <span className="block text-sm font-semibold text-ink mb-1">Telefone</span>
            <input className={inputClass} value={form.telefone} onChange={(e) => update("telefone", e.target.value)} />
          </label>
          <AddressAutocomplete value={endereco} onSelect={setEndereco} label="Endereço de retirada" />
          <DeliveryRadiusMap origem={endereco} raioKm={raioEntregaKm} onChange={setRaioEntregaKm} />
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-sm font-semibold text-ink mb-1">Chave PIX para receber pagamentos</span>
              <input className={inputClass} value={form.chavePix} onChange={(e) => update("chavePix", e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-sm font-semibold text-ink mb-1">Tipo de chave PIX</span>
              <select className={inputClass} value={form.chavePixTipo} onChange={(e) => update("chavePixTipo", e.target.value)}>
                {TIPOS_CHAVE_PIX.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-xs text-ink-muted -mt-1">
            A chave PIX precisa estar no mesmo CPF/CNPJ do seu cadastro — senão o repasse é recusado por segurança.
          </p>

          <div>
            <span className="block text-sm font-semibold text-ink mb-1">Dias e horários de despacho</span>
            <p className="text-xs text-ink-muted mb-2">
              Marque os dias em que você despacha os produtos e o horário de expediente. O cliente vê essa previsão na
              página do produto.
            </p>
            <div className="space-y-1.5">
              {horarioFuncionamento.map((d, i) => (
                <div key={i} className="flex items-center gap-2 bg-surface border border-border rounded-lg px-3 py-2">
                  <label className="flex items-center gap-2 text-sm text-ink w-36 shrink-0">
                    <input
                      type="checkbox"
                      checked={d.ativo}
                      onChange={(e) => updateHorarioDia(i, "ativo", e.target.checked)}
                    />
                    {DIAS_SEMANA[i]}
                  </label>
                  <input
                    type="time"
                    className="rounded-lg border border-border bg-white px-2 py-1 text-sm text-ink disabled:opacity-50"
                    value={d.inicio}
                    disabled={!d.ativo}
                    onChange={(e) => updateHorarioDia(i, "inicio", e.target.value)}
                  />
                  <span className="text-ink-muted text-sm">às</span>
                  <input
                    type="time"
                    className="rounded-lg border border-border bg-white px-2 py-1 text-sm text-ink disabled:opacity-50"
                    value={d.fim}
                    disabled={!d.ativo}
                    onChange={(e) => updateHorarioDia(i, "fim", e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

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
            {repasses.map((r) => {
              const statusInfo = REPASSE_STATUS_LABEL[r.status] || REPASSE_STATUS_LABEL.pendente;
              return (
                <div key={r.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3 text-sm">
                  <span>Pedido #{r.pedidoId}</span>
                  <span className="font-semibold">{formatMoney(r.valor)}</span>
                  <span className={statusInfo.classe}>{statusInfo.texto}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
