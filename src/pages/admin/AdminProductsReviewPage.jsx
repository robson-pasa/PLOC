import { useEffect, useState } from "react";
import { Check, X, Phone } from "lucide-react";
import { apiJson, formatMoney } from "../../api.js";

const FILTROS = [
  { key: "em_analise", label: "Aguardando aprovação" },
  { key: "publicado", label: "No ar" },
  { key: "reprovado", label: "Reprovados" },
];

const MOTIVOS_RAPIDOS = [
  "Produto não permitido no PLOC (conteúdo adulto/erótico).",
  "Produto proibido por lei ou perigoso.",
  "Fotos não mostram bem o produto — envie fotos reais e nítidas.",
  "Título ou descrição incompletos ou não batem com as fotos.",
];

function CartaoProduto({ produto, onFeito }) {
  const [reprovando, setReprovando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function acao(tipo) {
    setErro("");
    setEnviando(true);
    try {
      await apiJson(`/produtos/admin/${produto.id}/${tipo}`, {
        method: "POST",
        body: JSON.stringify(tipo === "reprovar" ? { motivo } : {}),
        headers: { "Content-Type": "application/json" },
      });
      onFeito();
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  const textoContrato = produto.condicoesAdicionais || produto.contratoTexto;

  return (
    <div className="bg-surface border border-border rounded-xl p-4 space-y-3">
      <div className="flex gap-2 overflow-x-auto">
        {produto.fotos.map((f) => (
          <a key={f.id} href={`/api/uploads/${f.path}`} target="_blank" rel="noreferrer" className="shrink-0">
            <img src={`/api/uploads/${f.path}`} alt="" className="w-24 h-24 rounded-lg object-cover border border-border" />
          </a>
        ))}
        {produto.fotos.length === 0 && <p className="text-xs text-ink-muted">Sem fotos.</p>}
      </div>
      {produto.videoPath && <video controls className="w-full max-w-sm rounded-lg" src={`/api/uploads/${produto.videoPath}`} />}

      <div>
        <p className="font-bold text-ink">{produto.titulo}</p>
        <p className="text-xs text-ink-muted">
          {produto.categoriaNome} · {formatMoney(produto.valorDiaria)}/dia · estoque {produto.quantidadeTotal ?? "—"}
        </p>
        <p className="text-xs text-ink-muted flex items-center gap-1 mt-0.5">
          {produto.vendedorNome}
          {produto.vendedorTelefone && (
            <>
              {" · "}
              <Phone size={11} /> {produto.vendedorTelefone}
            </>
          )}
        </p>
      </div>

      {produto.descricao && <p className="text-sm text-ink whitespace-pre-line">{produto.descricao}</p>}
      {textoContrato && (
        <details className="text-xs text-ink-muted">
          <summary className="cursor-pointer font-semibold">Texto escrito pelo fornecedor no contrato</summary>
          <p className="whitespace-pre-line mt-1 max-h-48 overflow-y-auto">{textoContrato}</p>
        </details>
      )}
      {produto.motivoReprovacao && (
        <p className="text-xs text-danger">Motivo da reprovação: {produto.motivoReprovacao}</p>
      )}

      {reprovando ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS_RAPIDOS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMotivo(m)}
                className="text-xs px-2 py-1 rounded-full border border-border text-ink-muted hover:text-ink"
              >
                {m}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Motivo (o fornecedor vai ver)"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink"
          />
          <div className="flex gap-2">
            <button
              onClick={() => acao("reprovar")}
              disabled={enviando || !motivo.trim()}
              className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-danger text-white disabled:opacity-50"
            >
              {produto.status === "publicado" ? "Tirar do ar" : "Confirmar reprovação"}
            </button>
            <button onClick={() => setReprovando(false)} className="text-sm font-semibold px-3 py-1.5 rounded-lg border border-border text-ink-muted">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          {produto.status !== "publicado" && (
            <button
              onClick={() => acao("aprovar")}
              disabled={enviando}
              className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg bg-secondary text-white disabled:opacity-50"
            >
              <Check size={15} /> Aprovar
            </button>
          )}
          {produto.status !== "reprovado" && (
            <button
              onClick={() => setReprovando(true)}
              disabled={enviando}
              className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg border border-danger text-danger disabled:opacity-50"
            >
              <X size={15} /> {produto.status === "publicado" ? "Tirar do ar" : "Reprovar"}
            </button>
          )}
        </div>
      )}
      {erro && <p className="text-xs text-danger">{erro}</p>}
    </div>
  );
}

export default function AdminProductsReviewPage({ onContagem }) {
  const [filtro, setFiltro] = useState("em_analise");
  const [dados, setDados] = useState(null);

  function recarregar() {
    apiJson(`/produtos/admin/analise?status=${filtro}`)
      .then((d) => {
        setDados(d);
        onContagem?.(d.aguardando);
      })
      .catch(() => setDados({ aguardando: 0, produtos: [] }));
  }

  useEffect(recarregar, [filtro]);

  return (
    <div>
      <h2 className="text-lg font-bold text-ink mb-1">Aprovação de produtos</h2>
      <p className="text-xs text-ink-muted mb-4">
        Produto novo só aparece no site depois de aprovado aqui. Se o fornecedor mudar título, descrição, categoria,
        fotos, vídeo ou o texto do contrato, ele volta para esta fila.
      </p>
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {FILTROS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFiltro(f.key)}
            className={`shrink-0 text-sm font-semibold px-3 py-1.5 rounded-full border ${
              filtro === f.key ? "bg-accent text-white border-accent" : "border-border text-ink-muted"
            }`}
          >
            {f.label}
            {f.key === "em_analise" && dados?.aguardando ? ` (${dados.aguardando})` : ""}
          </button>
        ))}
      </div>
      {!dados ? (
        <p className="text-ink-muted text-sm">Carregando...</p>
      ) : dados.produtos.length === 0 ? (
        <p className="text-ink-muted text-sm">
          {filtro === "em_analise" ? "Nenhum produto aguardando aprovação." : "Nenhum produto aqui."}
        </p>
      ) : (
        <div className="space-y-3">
          {dados.produtos.map((p) => (
            <CartaoProduto key={p.id} produto={p} onFeito={recarregar} />
          ))}
        </div>
      )}
    </div>
  );
}
