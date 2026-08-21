import { Package, Clock } from "lucide-react";
import { formatMoney, formatarPrevisaoDespacho } from "../api.js";

export default function ProductCard({ produto, onClick }) {
  const previsaoDespacho = formatarPrevisaoDespacho(produto.vendedorHorarioFuncionamento);

  return (
    <button
      onClick={onClick}
      className="text-left bg-surface border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-pop hover:-translate-y-1 transition-all duration-200 group"
    >
      <div className="relative aspect-square w-full bg-accent-light flex items-center justify-center overflow-hidden">
        {produto.capaPath ? (
          <img
            src={`/api/uploads/${produto.capaPath}`}
            alt={produto.titulo}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <Package className="text-accent" size={40} />
        )}
        <span className="absolute top-2 left-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-brand/85 text-white backdrop-blur">
          {produto.categoriaNome}
        </span>
      </div>
      <div className="p-3">
        <h3 className="font-bold text-ink text-sm leading-tight line-clamp-2 group-hover:text-accent transition">
          {produto.titulo}
        </h3>
        <p className="text-xs text-ink-muted mt-1">{produto.vendedorNome}</p>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-base font-extrabold text-accent">{formatMoney(produto.valorDiaria)}</span>
          <span className="text-[11px] text-ink-muted font-medium">/dia</span>
        </div>
        {previsaoDespacho && (
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink-muted">
            <Clock size={11} /> {previsaoDespacho}
          </p>
        )}
      </div>
    </button>
  );
}
