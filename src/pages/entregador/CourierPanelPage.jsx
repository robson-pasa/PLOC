import { useEffect, useState } from "react";
import { MapPin, Package, Phone, Timer, CheckCircle2 } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";
import VehicleIcon, { nomeDoVeiculo } from "../../components/VehicleIcon.jsx";
import { useContagem } from "../../components/DeliveryStatus.jsx";
import WhatsAppLink from "../../components/WhatsAppLink.jsx";
import DeliveryRouteMap from "../../components/DeliveryRouteMap.jsx";

const ABAS = [
  { key: "ofertas", label: "Disponíveis" },
  { key: "minhas", label: "Minhas entregas" },
  { key: "perfil", label: "Perfil e recebimentos" },
];

const STATUS_ENTREGA = {
  aceita: "Aceita — vá retirar o produto",
  coletada: "Retirada — a caminho do cliente",
  entregue: "Entregue — aguardando o cliente confirmar",
  recebida: "Concluída",
};

const STATUS_REPASSE = {
  pendente: "A receber",
  processando: "Enviando PIX",
  liberado: "Pago",
  falhou: "Falhou — a PLOC vai verificar",
};

function Oferta({ oferta, destaque, onAceitar, onSumiu }) {
  const { texto, restante } = useContagem(oferta.expiraEm, onSumiu);
  const [aceitando, setAceitando] = useState(false);
  return (
    <div className={`bg-surface border rounded-xl p-4 space-y-2 ${destaque ? "border-accent ring-2 ring-accent/30" : "border-border"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xl font-extrabold text-secondary">{formatMoney(oferta.valorLiquido)}</p>
        <span className={`inline-flex items-center gap-1 text-sm font-bold ${restante < 60000 ? "text-danger" : "text-accent-dark"}`}>
          <Timer size={16} /> {texto}
        </span>
      </div>
      <p className="text-sm text-ink flex items-start gap-1.5">
        <MapPin size={15} className="mt-0.5 shrink-0 text-ink-muted" />
        <span>
          Retirar em <b>{oferta.origemResumo}</b> → entregar em <b>{oferta.destinoResumo}</b>
        </span>
      </p>
      <DeliveryRouteMap mapa={oferta.mapa} />
      <p className="text-xs text-ink-muted flex items-center gap-1.5">
        <VehicleIcon veiculo={oferta.veiculoMinimo} size={15} /> {nomeDoVeiculo(oferta.veiculoMinimo)} ou maior · {oferta.pesoKg} kg ·{" "}
        {oferta.volumeM3} m³
      </p>
      <button
        onClick={async () => {
          setAceitando(true);
          await onAceitar(oferta.id);
          setAceitando(false);
        }}
        disabled={aceitando || restante === 0}
        className="w-full bg-accent text-white font-bold py-2.5 rounded-full disabled:opacity-50"
      >
        {aceitando ? "Aceitando..." : "Aceitar entrega"}
      </button>
    </div>
  );
}

function MinhaEntrega({ e, onAcao }) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4 space-y-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-ink">Pedido #{e.pedidoId}</p>
        <span className="text-xs font-semibold text-secondary">{STATUS_ENTREGA[e.status] || e.status}</span>
      </div>
      <p className="text-ink-muted text-xs flex items-center gap-1">
        <Package size={13} /> {(e.itens || []).map((i) => `${i.quantidade}x ${i.titulo}`).join(", ")}
      </p>
      {["aceita", "coletada"].includes(e.status) && <DeliveryRouteMap mapa={e.mapa} altura={190} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="bg-bg rounded-lg p-2">
          <p className="text-xs font-semibold text-ink-muted">Retirar com</p>
          <p className="font-semibold text-ink">{e.retirada.nome}</p>
          <p className="text-xs text-ink">{e.retirada.endereco}</p>
          <p className="text-xs text-ink-muted inline-flex items-center gap-1">
            <Phone size={11} /> {e.retirada.telefone}
          </p>
          <WhatsAppLink telefone={e.retirada.telefone} texto="WhatsApp" />
        </div>
        <div className="bg-bg rounded-lg p-2">
          <p className="text-xs font-semibold text-ink-muted">Entregar para</p>
          <p className="font-semibold text-ink">{e.destino.nome}</p>
          <p className="text-xs text-ink">{e.destino.endereco}</p>
          <p className="text-xs text-ink-muted inline-flex items-center gap-1">
            <Phone size={11} /> {e.destino.telefone}
          </p>
          <WhatsAppLink telefone={e.destino.telefone} texto="WhatsApp" />
        </div>
      </div>
      <p className="text-xs text-ink-muted">Você recebe {formatMoney(e.valorLiquido)} quando o cliente confirmar o recebimento.</p>
      {e.status === "aceita" && (
        <button onClick={() => onAcao(e.id, "coletei")} className="w-full bg-secondary text-white font-bold py-2 rounded-full">
          Retirei o produto
        </button>
      )}
      {e.status === "coletada" && (
        <button onClick={() => onAcao(e.id, "entreguei")} className="w-full bg-secondary text-white font-bold py-2 rounded-full">
          Entreguei ao cliente
        </button>
      )}
    </div>
  );
}

function Perfil() {
  const [eu, setEu] = useState(null);
  const [repasses, setRepasses] = useState([]);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    apiJson("/entregadores/me").then(setEu).catch(() => {});
    apiJson("/entregadores/repasses").then(setRepasses).catch(() => {});
  }, []);

  async function salvar(campos) {
    setErro("");
    setSalvo(false);
    try {
      setEu(await apiJson("/entregadores/me", { method: "PATCH", body: JSON.stringify(campos), headers: { "Content-Type": "application/json" } }));
      setSalvo(true);
    } catch (err) {
      setErro(err.message);
    }
  }

  if (!eu) return <p className="text-ink-muted text-sm">Carregando...</p>;
  const inputClass = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";
  return (
    <div className="space-y-6">
      <div className="bg-surface border border-border rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <VehicleIcon veiculo={eu.veiculo} size={24} className="text-accent-dark" />
            <div>
              <p className="font-bold text-ink">{eu.nome}</p>
              <p className="text-xs text-ink-muted">
                {nomeDoVeiculo(eu.veiculo)} {eu.placa} · raio de {eu.raioAtuacaoKm} km
              </p>
            </div>
          </div>
          <button
            onClick={() => salvar({ disponivel: !eu.disponivel })}
            className={`text-xs font-bold px-3 py-1.5 rounded-full ${eu.disponivel ? "bg-secondary text-white" : "bg-border text-ink-muted"}`}
          >
            {eu.disponivel ? "Recebendo entregas" : "Pausado"}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-ink">
            Raio (km)
            <input type="number" min={1} max={100} className={inputClass} defaultValue={eu.raioAtuacaoKm} onBlur={(e) => salvar({ raioAtuacaoKm: e.target.value })} />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Celular
            <input className={inputClass} defaultValue={eu.telefone} onBlur={(e) => e.target.value !== eu.telefone && salvar({ telefone: e.target.value })} />
          </label>
          <label className="block text-xs font-semibold text-ink col-span-2">
            Chave PIX ({eu.chavePixTipo}) — no seu CPF
            <input className={inputClass} defaultValue={eu.chavePix} onBlur={(e) => e.target.value !== eu.chavePix && salvar({ chavePix: e.target.value })} />
          </label>
        </div>
        <p className="text-xs text-ink-muted">Para mudar o veículo ou o CPF, fale com a PLOC.</p>
        {salvo && (
          <p className="text-xs text-secondary flex items-center gap-1">
            <CheckCircle2 size={13} /> Salvo.
          </p>
        )}
        {erro && <p className="text-xs text-danger">{erro}</p>}
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink mb-2">Recebimentos</h2>
        {repasses.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhum recebimento ainda.</p>
        ) : (
          <div className="space-y-2">
            {repasses.map((r) => (
              <div key={r.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3 text-sm">
                <span>Pedido #{r.pedidoId}</span>
                <span className="font-semibold">{formatMoney(r.valor)}</span>
                <span className={r.status === "liberado" ? "text-secondary" : "text-accent-dark"}>{STATUS_REPASSE[r.status] || r.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CourierPanelPage({ entregaDestaque }) {
  const [aba, setAba] = useState("ofertas");
  const [ofertas, setOfertas] = useState([]);
  const [minhas, setMinhas] = useState([]);
  const [aviso, setAviso] = useState("");

  function carregar() {
    apiJson("/entregadores/ofertas").then(setOfertas).catch(() => {});
    apiJson("/entregadores/minhas").then(setMinhas).catch(() => {});
  }

  // Entregas novas aparecem sozinhas (o aviso principal é o SMS).
  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 10000);
    return () => clearInterval(t);
  }, []);

  async function aceitar(id) {
    setAviso("");
    try {
      await apiJson(`/entregadores/ofertas/${id}/aceitar`, { method: "POST" });
      setAviso("Entrega aceita! Os endereços e contatos estão em \"Minhas entregas\".");
      setAba("minhas");
    } catch (err) {
      setAviso(err.message);
    }
    carregar();
  }

  async function acao(id, tipo) {
    if (tipo === "entreguei" && !window.confirm("Confirmar que entregou o produto ao cliente?")) return;
    try {
      await apiJson(`/entregadores/entregas/${id}/${tipo}`, { method: "POST" });
    } catch (err) {
      alert(err.message);
    }
    carregar();
  }

  const ativas = minhas.filter((e) => ["aceita", "coletada"].includes(e.status));

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-24">
      <h1 className="text-2xl font-bold text-ink mb-4">Painel do entregador</h1>
      <div className="flex gap-1 mb-4 border-b border-border overflow-x-auto">
        {ABAS.map((a) => (
          <button
            key={a.key}
            onClick={() => setAba(a.key)}
            className={`shrink-0 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px ${
              aba === a.key ? "border-accent text-accent-dark" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {a.label}
            {a.key === "ofertas" && ofertas.length > 0 && ` (${ofertas.length})`}
            {a.key === "minhas" && ativas.length > 0 && ` (${ativas.length})`}
          </button>
        ))}
      </div>
      {aviso && <p className="text-sm bg-brand-light text-ink rounded-lg p-3 mb-3">{aviso}</p>}

      {aba === "ofertas" &&
        (ofertas.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Nenhuma entrega disponível agora. Quando aparecer uma na sua região, você recebe um SMS.
          </p>
        ) : (
          <div className="space-y-3">
            {ofertas.map((o) => (
              <Oferta key={o.id} oferta={o} destaque={String(o.id) === String(entregaDestaque)} onAceitar={aceitar} onSumiu={carregar} />
            ))}
          </div>
        ))}

      {aba === "minhas" &&
        (minhas.length === 0 ? (
          <p className="text-sm text-ink-muted">Você ainda não aceitou nenhuma entrega.</p>
        ) : (
          <div className="space-y-3">
            {minhas.map((e) => (
              <MinhaEntrega key={e.id} e={e} onAcao={acao} />
            ))}
          </div>
        ))}

      {aba === "perfil" && <Perfil />}
    </div>
  );
}
