import { Package } from "lucide-react";
import { formatMoney } from "../api.js";

export default function ProductCard({ produto, onClick }) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-surface border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-0.5 transition group"
    >
      <div className="aspect-square w-full bg-accent-light flex items-center justify-center overflow-hidden">
        {produto.capaPath ? (
          <img src={`/api/uploads/${produto.capaPath}`} alt={produto.titulo} className="w-full h-full object-cover" />
        ) : (
          <Package className="text-accent" size={40} />
        )}
      </div>
      <div className="p-3">
        <h3 className="font-bold text-ink text-sm leading-tight line-clamp-2 group-hover:text-accent-dark transition">
          {produto.titulo}
        </h3>
        <p className="text-xs text-ink-muted mt-1">{produto.vendedorNome}</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-secondary-light text-secondary">
            {produto.categoriaNome}
          </span>
          <span className="text-sm font-bold text-accent-dark">{formatMoney(produto.valorDiaria)}/dia</span>
        </div>
      </div>
    </button>
  );
}
