import { useEffect, useState } from "react";
import { Check, X, Pause, Play, Pencil, Phone, Mail, MapPin, Wallet } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";
import VehicleIcon, { nomeDoVeiculo, VehiclePicker } from "../../components/VehicleIcon.jsx";

const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";

const STATUS_STYLE = {
  pendente: "bg-accent-light text-accent-dark",
  aprovado: "bg-secondary-light text-secondary",
  rejeitado: "bg-danger-light text-danger",
  suspenso: "bg-danger-light text-danger",
};

const STATUS_ENTREGA = {
  ofertada: "Procurando entregador",
  aceita: "Aceita",
  coletada: "Retirada",
  entregue: "Entregue",
  recebida: "Recebida pelo cliente",
  cancelada: "Cancelada",
};

const TIPOS_CHAVE_PIX = ["CPF", "EMAIL", "TELEFONE", "ALEATORIA", "CNPJ"];

function Editar({ e, onFechar }) {
  const [form, setForm] = useState({
    nome: e.nome,
    cpf: e.cpf,
    telefone: e.telefone,
    veiculo: e.veiculo,
    placa: e.placa,
    raioAtuacaoKm: e.raioAtuacaoKm,
    chavePix: e.chavePix,
    chavePixTipo: e.chavePixTipo,
  });
  const [erro, setErro] = useState("");
  const update = (c, v) => setForm((f) => ({ ...f, [c]: v }));

  async function salvar() {
    setErro("");
    try {
      await apiJson(`/entregadores/admin/${e.id}`, { method: "PATCH", body: JSON.stringify(form), headers: { "Content-Type": "application/json" } });
      onFechar(true);
    } catch (err) {
      setErro(err.message);
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3 space-y-2">
      <VehiclePicker value={form.veiculo} onChange={(v) => update("veiculo", v)} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {[
          ["nome", "Nome"],
          ["cpf", "CPF"],
          ["telefone", "Celular"],
          ["placa", "Placa"],
          ["raioAtuacaoKm", "Raio (km)"],
          ["chavePix", "Chave PIX"],
        ].map(([campo, rotulo]) => (
          <label key={campo} className="block text-xs font-semibold text-ink">
            {rotulo}
            <input className={inputClass} value={form[campo] ?? ""} onChange={(ev) => update(campo, ev.target.value)} />
          </label>
        ))}
        <label className="block text-xs font-semibold text-ink">
          Tipo de chave PIX
          <select className={inputClass} value={form.chavePixTipo} onChange={(ev) => update("chavePixTipo", ev.target.value)}>
            {TIPOS_CHAVE_PIX.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {erro && <p className="text-xs text-danger">{erro}</p>}
      <div className="flex gap-2">
        <button onClick={salvar} className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-accent text-white">
          Salvar
        </button>
        <button onClick={() => onFechar(false)} className="text-sm font-semibold px-3 py-1.5 rounded-lg border border-border text-ink-muted">
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default function AdminCouriersPage() {
  const [entregadores, setEntregadores] = useState([]);
  const [entregas, setEntregas] = useState([]);
  const [editando, setEditando] = useState(null);

  function recarregar() {
    apiJson("/entregadores/admin").then(setEntregadores).catch(() => {});
    apiJson("/entregadores/admin/entregas").then(setEntregas).catch(() => {});
  }
  useEffect(recarregar, []);

  async function acao(id, rota) {
    await apiJson(`/entregadores/admin/${id}/${rota}`, { method: "POST" });
    recarregar();
  }

  const pendentes = entregadores.filter((e) => e.status === "pendente");

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold text-ink mb-3">Entregadores ({entregadores.length})</h2>
        {pendentes.length > 0 && <p className="text-sm text-accent-dark font-semibold mb-2">{pendentes.length} aguardando aprovação</p>}
        {entregadores.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhum entregador cadastrado ainda.</p>
        ) : (
          <div className="space-y-2">
            {entregadores.map((e) => (
              <div key={e.id} className="bg-surface border border-border rounded-xl p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex gap-2">
                    <VehicleIcon veiculo={e.veiculo} size={22} className="text-accent-dark shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {e.nome} <span className="text-xs text-ink-muted font-normal">· {nomeDoVeiculo(e.veiculo)} {e.placa}</span>
                      </p>
                      <div className="text-xs text-ink-muted grid grid-cols-1 sm:grid-cols-2 gap-x-3">
                        <span>CPF: {e.cpf}</span>
                        <span className="inline-flex items-center gap-1">
                          <Phone size={11} /> {e.telefone}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <Mail size={11} /> {e.email}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Wallet size={11} /> PIX ({e.chavePixTipo}): {e.chavePix}
                        </span>
                        <span className="inline-flex items-center gap-1 sm:col-span-2">
                          <MapPin size={11} /> {e.enderecoBase} · raio {e.raioAtuacaoKm} km{e.disponivel ? "" : " · pausado"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STATUS_STYLE[e.status]}`}>{e.status}</span>
                    <div className="flex gap-1">
                      {e.status === "pendente" && (
                        <>
                          <button onClick={() => acao(e.id, "aprovar")} title="Aprovar" className="p-1.5 rounded-lg text-secondary hover:bg-secondary-light">
                            <Check size={16} />
                          </button>
                          <button onClick={() => acao(e.id, "rejeitar")} title="Rejeitar" className="p-1.5 rounded-lg text-danger hover:bg-danger-light">
                            <X size={16} />
                          </button>
                        </>
                      )}
                      {e.status === "aprovado" && (
                        <button onClick={() => acao(e.id, "suspender")} title="Suspender" className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-light">
                          <Pause size={16} />
                        </button>
                      )}
                      {["suspenso", "rejeitado"].includes(e.status) && (
                        <button onClick={() => acao(e.id, "reativar")} title="Aprovar/reativar" className="p-1.5 rounded-lg text-ink-muted hover:text-secondary hover:bg-secondary-light">
                          <Play size={16} />
                        </button>
                      )}
                      <button onClick={() => setEditando(editando === e.id ? null : e.id)} title="Editar" className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-accent-light">
                        <Pencil size={16} />
                      </button>
                    </div>
                  </div>
                </div>
                {editando === e.id && (
                  <Editar
                    e={e}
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

      <div>
        <h2 className="text-lg font-bold text-ink mb-3">Últimas entregas</h2>
        {entregas.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhuma entrega ainda.</p>
        ) : (
          <div className="space-y-1.5">
            {entregas.map((en) => (
              <div key={en.id} className="flex flex-wrap items-center justify-between gap-2 bg-surface border border-border rounded-lg px-3 py-2 text-xs">
                <span className="font-semibold text-ink">Pedido #{en.pedidoId}</span>
                <span className="text-ink-muted">{en.vendedorNome}</span>
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <VehicleIcon veiculo={en.veiculoMinimo} size={13} /> {nomeDoVeiculo(en.veiculoMinimo)}+
                </span>
                <span className="text-ink-muted">
                  {en.responsavel === "fornecedor" ? "Fornecedor entrega" : en.entregadorNome || `${en.avisados} avisado(s)`}
                </span>
                <span>
                  {formatMoney(en.valorFrete)} → {formatMoney(en.valorLiquido)}
                </span>
                <span className="font-semibold text-secondary">{STATUS_ENTREGA[en.status] || en.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
