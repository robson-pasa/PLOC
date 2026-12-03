import { useEffect, useState } from "react";
import { Check, X, Pause, Play, Phone, Mail, MapPin, Wallet, Radar, Pencil, IdCard } from "lucide-react";
import { apiJson } from "../../api.js";

function ContatoFornecedor({ v }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-ink-muted mt-1">
      <a href={`tel:${v.telefone}`} className="inline-flex items-center gap-1.5 hover:text-ink">
        <Phone size={12} /> {v.telefone}
      </a>
      <a href={`mailto:${v.email}`} className="inline-flex items-center gap-1.5 hover:text-ink truncate">
        <Mail size={12} /> {v.email}
      </a>
      <span className="inline-flex items-center gap-1.5 col-span-1 sm:col-span-2">
        <MapPin size={12} /> {v.enderecoRetirada}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <IdCard size={12} /> CPF/CNPJ: {v.cpfCnpj}
      </span>
      {v.chavePix && (
        <span className="inline-flex items-center gap-1.5">
          <Wallet size={12} /> PIX ({v.chavePixTipo || "tipo?"}): {v.chavePix}
        </span>
      )}
      {v.raioEntregaKm != null && (
        <span className="inline-flex items-center gap-1.5">
          <Radar size={12} /> Entrega até {v.raioEntregaKm} km
        </span>
      )}
    </div>
  );
}

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";

const TIPOS_CHAVE_PIX = [
  { value: "", label: "Selecione..." },
  { value: "CPF", label: "CPF" },
  { value: "CNPJ", label: "CNPJ" },
  { value: "EMAIL", label: "E-mail" },
  { value: "TELEFONE", label: "Telefone" },
  { value: "ALEATORIA", label: "Chave aleatória" },
];

function EditarFornecedor({ v, onFechar }) {
  const [form, setForm] = useState({
    nomeFantasia: v.nomeFantasia || "",
    cpfCnpj: v.cpfCnpj || "",
    telefone: v.telefone || "",
    chavePix: v.chavePix || "",
    chavePixTipo: v.chavePixTipo || "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const update = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  async function salvar() {
    setErro("");
    setSalvando(true);
    try {
      await apiJson(`/vendedores/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify(form),
        headers: { "Content-Type": "application/json" },
      });
      onFechar(true);
    } catch (err) {
      setErro(err.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
      <label className="block text-xs font-semibold text-ink">
        Nome fantasia
        <input className={inputClass} value={form.nomeFantasia} onChange={(e) => update("nomeFantasia", e.target.value)} />
      </label>
      <label className="block text-xs font-semibold text-ink">
        CPF/CNPJ
        <input className={inputClass} value={form.cpfCnpj} onChange={(e) => update("cpfCnpj", e.target.value)} />
      </label>
      <label className="block text-xs font-semibold text-ink">
        Telefone
        <input className={inputClass} value={form.telefone} onChange={(e) => update("telefone", e.target.value)} />
      </label>
      <label className="block text-xs font-semibold text-ink">
        Tipo de chave PIX
        <select className={inputClass} value={form.chavePixTipo} onChange={(e) => update("chavePixTipo", e.target.value)}>
          {TIPOS_CHAVE_PIX.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-semibold text-ink sm:col-span-2">
        Chave PIX
        <input className={inputClass} value={form.chavePix} onChange={(e) => update("chavePix", e.target.value)} />
      </label>
      <p className="text-xs text-ink-muted sm:col-span-2">
        O repasse só vai para chave PIX no mesmo CPF/CNPJ do cadastro (ou de sócio conferido na Receita).
      </p>
      {erro && <p className="text-xs text-danger sm:col-span-2">{erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button onClick={salvar} disabled={salvando} className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-accent text-white disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar"}
        </button>
        <button onClick={() => onFechar(false)} className="text-sm font-semibold px-3 py-1.5 rounded-lg border border-border text-ink-muted">
          Cancelar
        </button>
      </div>
    </div>
  );
}

const STATUS_STYLE = {
  pendente: "bg-accent-light text-accent-dark",
  aprovado: "bg-secondary-light text-secondary",
  rejeitado: "bg-danger-light text-danger",
  suspenso: "bg-danger-light text-danger",
};

export default function AdminVendorsPage() {
  const [vendedores, setVendedores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(null);

  function recarregar() {
    setLoading(true);
    apiJson("/vendedores/admin")
      .then(setVendedores)
      .catch(() => setVendedores([]))
      .finally(() => setLoading(false));
  }

  useEffect(recarregar, []);

  async function acao(id, rota) {
    await apiJson(`/vendedores/${id}/${rota}`, { method: "POST" });
    recarregar();
  }

  const pendentes = vendedores.filter((v) => v.status === "pendente");
  const outros = vendedores.filter((v) => v.status !== "pendente");

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-4">Fornecedores pendentes ({pendentes.length})</h2>
      <div className="space-y-2 mb-8">
        {pendentes.length === 0 && <p className="text-ink-muted text-sm">Nenhum cadastro pendente.</p>}
        {pendentes.map((v) => (
          <div key={v.id} className="bg-surface border border-border rounded-xl p-4">
            <p className="font-bold text-ink">{v.nomeFantasia}</p>
            <ContatoFornecedor v={v} />
            <div className="flex gap-2 mt-3">
              <button onClick={() => acao(v.id, "aprovar")} className="inline-flex items-center gap-1 text-sm font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                <Check size={14} /> Aprovar
              </button>
              <button onClick={() => acao(v.id, "rejeitar")} className="inline-flex items-center gap-1 text-sm font-semibold px-3 py-1.5 rounded-lg border border-danger text-danger">
                <X size={14} /> Rejeitar
              </button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="text-lg font-bold text-ink mb-4">Todos os fornecedores</h2>
      {loading ? (
        <p className="text-ink-muted">Carregando...</p>
      ) : (
        <div className="space-y-2">
          {outros.map((v) => (
            <div key={v.id} className="bg-surface border border-border rounded-xl p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">{v.nomeFantasia}</p>
                <ContatoFornecedor v={v} />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => setEditando(editando === v.id ? null : v.id)} title="Editar" className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-accent-light">
                  <Pencil size={16} />
                </button>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STATUS_STYLE[v.status]}`}>{v.status}</span>
                {v.status === "aprovado" && (
                  <button onClick={() => acao(v.id, "suspender")} title="Suspender" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                    <Pause size={16} />
                  </button>
                )}
                {v.status === "suspenso" && (
                  <button onClick={() => acao(v.id, "reativar")} title="Reativar" className="p-1.5 rounded-lg text-ink-muted hover:text-secondary hover:bg-secondary-light">
                    <Play size={16} />
                  </button>
                )}
              </div>
            </div>
            {editando === v.id && (
              <EditarFornecedor
                v={v}
                onFechar={(salvou) => {
                  setEditando(null);
                  if (salvou) recarregar();
                }}
              />
            )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
