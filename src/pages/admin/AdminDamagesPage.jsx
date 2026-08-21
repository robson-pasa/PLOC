import { useEffect, useState } from "react";
import { apiJson, formatMoney } from "../../api.js";

export default function AdminDamagesPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [repasses, setRepasses] = useState([]);

  function recarregar() {
    apiJson("/locacoes/admin/relatorio").then(setLocacoes).catch(() => {});
    apiJson("/locacoes/admin/repasses").then(setRepasses).catch(() => {});
  }

  useEffect(recarregar, []);

  async function aprovarDano(id) {
    await apiJson(`/locacoes/admin/danos/${id}/aprovar`, { method: "POST" });
    recarregar();
  }

  async function liberarRepasse(id) {
    await apiJson(`/locacoes/admin/repasses/${id}/liberar`, { method: "POST" });
    recarregar();
  }

  const danosPendentes = locacoes.filter((l) => l.danoStatus === "reportado");
  const danosEmAndamento = locacoes.filter((l) => ["aprovado_admin", "cobranca_gerada", "pago"].includes(l.danoStatus));

  const STATUS_LABEL = {
    aprovado_admin: "Aguardando o cliente escolher forma de pagamento",
    cobranca_gerada: "Cobrança gerada, aguardando pagamento",
    pago: "Pago",
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Danos reportados</h2>
        {danosPendentes.length === 0 ? (
          <p className="text-ink-muted text-sm">Nenhum dano pendente de aprovação.</p>
        ) : (
          <div className="space-y-2">
            {danosPendentes.map((l) => (
              <div key={l.id} className="bg-surface border border-border rounded-xl p-3">
                <p className="font-semibold text-ink">{l.produtoTitulo}</p>
                <p className="text-sm text-ink-muted mb-2">
                  {l.vendedorNome} · {l.clienteNome} · {formatMoney(l.danoValor)}
                </p>
                <p className="text-sm text-ink mb-2">{l.danoDescricao}</p>
                {l.fotosDevolucao.length > 0 && (
                  <div className="flex gap-2 mb-2">
                    {l.fotosDevolucao.map((f) => (
                      <img key={f.id} src={`/api/uploads/${f.path}`} alt="" className="w-16 h-16 rounded-lg object-cover border border-border" />
                    ))}
                  </div>
                )}
                {l.recebimentoAvariaReportada && (
                  <div className="bg-accent-light rounded-lg p-2 mb-2">
                    <p className="text-xs font-semibold text-accent-dark mb-1">
                      Atenção: cliente já reportou avaria no recebimento
                    </p>
                    <p className="text-xs text-ink-muted mb-1">{l.recebimentoAvariaDescricao}</p>
                    {l.fotosRecebimento.length > 0 && (
                      <div className="flex gap-2">
                        {l.fotosRecebimento.map((f) => (
                          <img key={f.id} src={`/api/uploads/${f.path}`} alt="" className="w-14 h-14 rounded-lg object-cover border border-border" />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <button onClick={() => aprovarDano(l.id)} className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-danger text-white">
                  Aprovar e gerar cobrança
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Cobranças de avaria em andamento</h2>
        {danosEmAndamento.length === 0 ? (
          <p className="text-ink-muted text-sm">Nenhuma cobrança de avaria em andamento.</p>
        ) : (
          <div className="space-y-2">
            {danosEmAndamento.map((l) => (
              <div key={l.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3 text-sm">
                <span>
                  {l.produtoTitulo} — {l.vendedorNome} · {l.clienteNome}
                </span>
                <span className="font-semibold">{formatMoney(l.danoValor)}</span>
                <span className={l.danoStatus === "pago" ? "text-secondary font-semibold" : "text-accent-dark"}>
                  {STATUS_LABEL[l.danoStatus]}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink mb-4">Repasses aos fornecedores</h2>
        {repasses.length === 0 ? (
          <p className="text-ink-muted text-sm">Nenhum repasse ainda.</p>
        ) : (
          <div className="space-y-2">
            {repasses.map((r) => (
              <div key={r.id} className="flex items-center justify-between bg-surface border border-border rounded-lg p-3 text-sm">
                <span>
                  {r.vendedorNome} — pedido #{r.pedidoId}
                </span>
                <span className="font-semibold">{formatMoney(r.valor)}</span>
                {r.status === "pendente" ? (
                  <button onClick={() => liberarRepasse(r.id)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white">
                    Liberar
                  </button>
                ) : (
                  <span className="text-secondary font-semibold">Liberado</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
