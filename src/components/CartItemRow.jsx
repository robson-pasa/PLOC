import { Minus, Plus, Trash2, Package } from "lucide-react";
import { formatMoney } from "../api.js";

const PLANO_INFO = {
  semanal: { dias: 7, label: "semana" },
  mensal: { dias: 30, label: "mês" },
};

export default function CartItemRow({ item, onQuantidadeChange, onRemover }) {
  const { dias, label } = PLANO_INFO[item.plano] || { dias: 1, label: "dia" };

  return (
    <div className="flex items-center gap-3 bg-surface border border-border rounded-xl p-3">
      <div className="w-14 h-14 rounded-lg bg-accent-light flex items-center justify-center overflow-hidden shrink-0">
        {item.capaPath ? (
          <img src={`/api/uploads/${item.capaPath}`} alt="" className="w-full h-full object-cover" />
        ) : (
          <Package className="text-accent" size={22} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-ink truncate">{item.titulo}</p>
        <p className="text-xs text-ink-muted">{formatMoney(item.valorDiaria * dias)}/{label}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onQuantidadeChange(Math.max(1, item.quantidade - 1))}
          className="w-7 h-7 rounded-full border border-border flex items-center justify-center text-ink-muted hover:text-ink"
        >
          <Minus size={14} />
        </button>
        <span className="w-6 text-center text-sm font-semibold">{item.quantidade}</span>
        <button
          onClick={() => onQuantidadeChange(item.quantidade + 1)}
          className="w-7 h-7 rounded-full border border-border flex items-center justify-center text-ink-muted hover:text-ink"
        >
          <Plus size={14} />
        </button>
      </div>
      <button onClick={onRemover} className="text-ink-muted hover:text-danger p-1">
        <Trash2 size={16} />
      </button>
    </div>
  );
}
