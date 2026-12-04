import { useEffect, useState } from "react";
import { Timer, Phone } from "lucide-react";
import VehicleIcon, { nomeDoVeiculo } from "./VehicleIcon.jsx";
import { formatMoney } from "../api.js";

// Contagem regressiva até expiraEm (ms); chama onFim uma vez quando zera.
export function useContagem(expiraEm, onFim) {
  const [restante, setRestante] = useState(() => Math.max(0, expiraEm - Date.now()));
  useEffect(() => {
    if (!expiraEm) return undefined;
    let avisou = false;
    const t = setInterval(() => {
      const r = Math.max(0, expiraEm - Date.now());
      setRestante(r);
      if (r === 0 && !avisou) {
        avisou = true;
        onFim?.();
      }
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiraEm]);
  const s = Math.ceil(restante / 1000);
  return { restante, texto: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
}

// Situação da entrega de ida de um pedido. quem: "cliente" | "fornecedor".
export default function DeliveryStatus({ entrega, quem, onPrazoAcabou }) {
  const { texto, restante } = useContagem(entrega?.status === "ofertada" ? entrega.expiraEm : 0, onPrazoAcabou);
  if (!entrega) return null;

  const caixa = "flex items-start gap-2 rounded-lg px-3 py-2 text-xs mb-2";
  if (entrega.status === "ofertada") {
    return (
      <div className={`${caixa} bg-accent-light text-accent-dark`}>
        <Timer size={15} className="shrink-0 mt-0.5" />
        <span>
          Procurando entregador ({nomeDoVeiculo(entrega.veiculoMinimo)} ou maior) — {restante > 0 ? texto : "encerrando..."}.
          {quem === "fornecedor" && " Se ninguém aceitar em 5 minutos, a entrega fica com você."}
        </span>
      </div>
    );
  }
  if (entrega.responsavel === "fornecedor" && ["aceita", "coletada"].includes(entrega.status)) {
    return (
      <div className={`${caixa} ${quem === "fornecedor" ? "bg-danger-light text-danger" : "bg-bg text-ink-muted"}`}>
        <Timer size={15} className="shrink-0 mt-0.5" />
        <span>
          {quem === "fornecedor"
            ? `Nenhum entregador aceitou: providencie a entrega. Você recebe o frete (${formatMoney(entrega.valorLiquido)}) quando o cliente confirmar o recebimento.`
            : "O fornecedor vai fazer a entrega."}
        </span>
      </div>
    );
  }
  if (entrega.responsavel === "entregador" && ["aceita", "coletada"].includes(entrega.status)) {
    return (
      <div className={`${caixa} bg-secondary-light text-ink`}>
        <VehicleIcon veiculo={entrega.entregadorVeiculo} size={16} className="shrink-0 text-secondary" />
        <span>
          <b>{entrega.entregadorNome}</b> ({nomeDoVeiculo(entrega.entregadorVeiculo)}
          {entrega.entregadorPlaca ? ` ${entrega.entregadorPlaca}` : ""}){" "}
          {entrega.status === "coletada" ? "já retirou o produto e está a caminho." : "aceitou a entrega e vai retirar o produto."}
          {entrega.entregadorTelefone && (
            <span className="inline-flex items-center gap-1 ml-1">
              <Phone size={11} /> {entrega.entregadorTelefone}
            </span>
          )}
        </span>
      </div>
    );
  }
  if (entrega.status === "entregue") {
    return (
      <div className={`${caixa} bg-secondary-light text-ink`}>
        <span>{quem === "cliente" ? "Entregue! Confirme abaixo que recebeu o produto." : "Entregue — aguardando o cliente confirmar o recebimento."}</span>
      </div>
    );
  }
  return null;
}
