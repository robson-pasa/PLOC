import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";

const REPASSE_STATUS_LABEL = {
  pendente: { texto: "Pendente", classe: "text-accent-dark" },
  processando: { texto: "Processando", classe: "text-accent-dark" },
  liberado: { texto: "Liberado", classe: "text-secondary font-semibold" },
  falhou: { texto: "Falhou", classe: "text-danger font-semibold" },
  retido_disputa: { texto: "Retido (disputa)", classe: "text-danger font-semibold" },
};

// Repasse recusado porque a chave PIX é de outra pessoa: confere na Receita se
// ela é sócia/titular do CNPJ do fornecedor e, se for, permite liberar mesmo assim.
function ConferirTitular({ repasse, onLiberado }) {
  const [resultado, setResultado] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  async function conferir() {
    setErro("");
    setCarregando(true);
    try {
      setResultado(await apiJson(`/locacoes/admin/repasses/${repasse.id}/conferir-titular`));
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  async function liberarMesmoAssim() {
    const r = resultado;
    if (!window.confirm(`Enviar ${formatMoney(repasse.valor)} para a chave de ${r.titular.nome}, sócio(a) de ${r.empresa.razaoSocial}?`)) return;
    setErro("");
    setCarregando(true);
    try {
      await apiJson(`/locacoes/admin/repasses/${repasse.id}/autorizar-titular`, { method: "POST" });
      await apiJson(`/locacoes/admin/repasses/${repasse.id}/liberar`, { method: "POST" }).catch(() => {});
      onLiberado();
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="mt-2 text-xs space-y-2">
      <p className="text-ink-muted">
        Dono da chave PIX: <b className="text-ink">{repasse.titularChaveNome || "não informado"}</b>
        {repasse.titularChaveDocumento ? ` (${repasse.titularChaveDocumento})` : ""} · cadastro do fornecedor:{" "}
        {repasse.vendedorCpfCnpj}
      </p>
      {!resultado && (
        <button
          onClick={conferir}
          disabled={carregando}
          className="font-semibold px-3 py-1.5 rounded-lg border border-border text-ink disabled:opacity-50"
        >
          {carregando ? "Consultando a Receita..." : "Verificar se é sócio do CNPJ"}
        </button>
      )}
      {resultado?.confere && (
        <div className="bg-secondary-light rounded-lg p-2 space-y-1">
          <p className="text-ink">
            ✔ Conferido na Receita Federal: <b>{resultado.socio.nome}</b> — {resultado.socio.qualificacao} de{" "}
            <b>{resultado.empresa.razaoSocial}</b> (CNPJ {resultado.empresa.cnpj}, {resultado.empresa.situacao}).
          </p>
          {resultado.socio.cpf && <p className="text-ink-muted">CPF na Receita: {resultado.socio.cpf}</p>}
          {resultado.soPeloNome && (
            <p className="text-accent-dark">Atenção: conferido só pelo nome (a Receita não mostra dígitos do CPF deste titular).</p>
          )}
          <button
            onClick={liberarMesmoAssim}
            disabled={carregando}
            className="font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white disabled:opacity-50"
          >
            {carregando ? "Enviando..." : "Liberar mesmo assim"}
          </button>
        </div>
      )}
      {resultado && !resultado.confere && (
        <p className="text-danger">Não confere: {resultado.motivo} Ajuste o CPF/CNPJ ou a chave PIX no cadastro do fornecedor.</p>
      )}
      {erro && <p className="text-danger">{erro}</p>}
    </div>
  );
}

export default function AdminDamagesPage() {
  const [locacoes, setLocacoes] = useState([]);
  const [repasses, setRepasses] = useState([]);
  const [saldo, setSaldo] = useState(null);
  const [liberando, setLiberando] = useState(null);
  const [webhook, setWebhook] = useState(null); // { url, signatureSecret?, validacaoSaqueUrl? } | { erro }
  const [registrandoWebhook, setRegistrandoWebhook] = useState(false);

  // Cadastra no serviço de repasse (Asaas ou Transfeera) o aviso automático
  // de transferência concluída. Transfeera: a assinatura secreta só aparece
  // agora (vai em TRANSFEERA_WEBHOOK_SECRET). Asaas: usa o
  // ASAAS_WEBHOOK_TOKEN já cadastrado na Railway.
  async function registrarWebhook() {
    if (!window.confirm(`Cadastrar no ${saldo?.servico || "serviço de repasse"} o aviso automático de transferência concluída? Faça isso uma vez só.`)) return;
    setRegistrandoWebhook(true);
    try {
      setWebhook(await apiJson("/locacoes/admin/repasses/webhook/registrar", { method: "POST" }));
    } catch (err) {
      setWebhook({ erro: err.message || "Não foi possível cadastrar." });
    } finally {
      setRegistrandoWebhook(false);
    }
  }

  function recarregar() {
    apiJson("/locacoes/admin/relatorio").then(setLocacoes).catch(() => {});
    apiJson("/locacoes/admin/repasses").then(setRepasses).catch(() => {});
    apiJson("/locacoes/admin/repasses/saldo")
      .then(setSaldo)
      .catch((err) => setSaldo({ disponivel: false, erro: err.message || "Não foi possível consultar o saldo." }));
  }

  useEffect(recarregar, []);

  async function aprovarDano(id) {
    await apiJson(`/locacoes/admin/danos/${id}/aprovar`, { method: "POST" });
    recarregar();
  }

  async function liberarRepasse(id) {
    setLiberando(id);
    try {
      await apiJson(`/locacoes/admin/repasses/${id}/liberar`, { method: "POST" });
    } catch {
      /* erro já fica registrado no repasse — só recarrega pra mostrar */
    } finally {
      setLiberando(null);
      recarregar();
    }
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
        {saldo && !saldo.disponivel && (
          <p className="mb-3 text-xs bg-brand-light rounded-lg p-3 text-ink-muted">
            {saldo.erro
              ? `Repasse automático configurado, mas o serviço não respondeu: ${saldo.erro} (confira a chave de API na Railway).`
              : "Repasse automático desligado: o botão Liberar só marca como pago (você faz o PIX por fora). Para ligar o Asaas, cadastre na Railway PAYOUT_PROVIDER=asaas, ASAAS_API_KEY, ASAAS_SANDBOX e ASAAS_WEBHOOK_TOKEN."}
          </p>
        )}
        {saldo?.disponivel && (
          <div className="mb-3 text-sm text-ink-muted space-y-2">
            <p>
              Saldo disponível no {saldo.servico}: <span className="font-semibold text-ink">{formatMoney(saldo.saldo)}</span>
            </p>
            <button
              type="button"
              onClick={registrarWebhook}
              disabled={registrandoWebhook}
              className="text-xs underline text-ink-muted hover:text-ink disabled:opacity-50"
            >
              {registrandoWebhook ? "Cadastrando..." : `Cadastrar aviso automático (webhook) do ${saldo.servico}`}
            </button>
            {webhook?.erro && <p className="text-danger text-xs">{webhook.erro}</p>}
            {webhook?.validacaoSaqueUrl && (
              <div className="text-xs bg-brand-light rounded-lg p-3 space-y-1 break-all">
                <p>✔ Aviso de status cadastrado no Asaas para {webhook.url}</p>
                <p>
                  Falta ligar a <b>validação de saque</b> no painel do Asaas (Integrações &gt; Mecanismos de segurança &gt;
                  Validação de saque via webhook), com esta URL e o mesmo token do <b>ASAAS_WEBHOOK_TOKEN</b>:
                </p>
                <code className="block font-mono text-ink">{webhook.validacaoSaqueUrl}</code>
              </div>
            )}
            {webhook?.signatureSecret && (
              <div className="text-xs bg-brand-light rounded-lg p-3 space-y-1 break-all">
                <p>✔ Aviso cadastrado para {webhook.url}</p>
                <p>
                  Copie agora (aparece só esta vez) e cadastre na Railway como <b>TRANSFEERA_WEBHOOK_SECRET</b>:
                </p>
                <code className="block font-mono text-ink">{webhook.signatureSecret}</code>
              </div>
            )}
          </div>
        )}
        {repasses.length === 0 ? (
          <p className="text-ink-muted text-sm">Nenhum repasse ainda.</p>
        ) : (
          <div className="space-y-2">
            {repasses.map((r) => {
              const statusInfo = REPASSE_STATUS_LABEL[r.status] || REPASSE_STATUS_LABEL.pendente;
              const podeLiberar = r.status === "pendente" || r.status === "falhou";
              return (
                <div key={r.id} className="bg-surface border border-border rounded-lg p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate">
                        {r.vendedorNome} — pedido #{r.pedidoId}
                        {r.tipo === "frete_ida" ? " · frete (entrega)" : r.tipo === "frete_volta" ? " · frete (busca)" : ""}
                      </p>
                      <p className="text-xs text-ink-muted truncate">
                        {r.chavePixTipo ? `${r.chavePixTipo}: ` : ""}
                        {r.chavePix || "sem chave PIX cadastrada"}
                      </p>
                    </div>
                    <span className="font-semibold shrink-0">{formatMoney(r.valor)}</span>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className={statusInfo.classe}>{statusInfo.texto}</span>
                      {podeLiberar && (
                        <button
                          onClick={() => liberarRepasse(r.id)}
                          disabled={liberando === r.id}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white disabled:opacity-50"
                        >
                          {liberando === r.id ? "Enviando..." : r.status === "falhou" ? "Tentar de novo" : "Liberar"}
                        </button>
                      )}
                    </div>
                  </div>
                  {r.status === "falhou" && r.erro && (
                    <p className="flex items-start gap-1.5 text-xs text-danger mt-2">
                      <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                      {r.erro}
                    </p>
                  )}
                  {r.status === "falhou" && r.titularChaveDocumento && /outro titular/.test(r.erro || "") && (
                    <ConferirTitular repasse={r} onLiberado={recarregar} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
