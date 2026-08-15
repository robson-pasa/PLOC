const STYLES = {
  aguardando_pagamento: "bg-accent-light text-accent-dark",
  pago: "bg-secondary-light text-secondary",
  aguardando_retirada_entrega: "bg-secondary-light text-secondary",
  em_locacao: "bg-secondary-light text-secondary",
  devolucao_solicitada: "bg-accent-light text-accent-dark",
  devolvido: "bg-border text-ink-muted",
  cancelado: "bg-danger-light text-danger",
  cancelado_expirado: "bg-danger-light text-danger",
};

const LABELS = {
  aguardando_pagamento: "Aguardando pagamento",
  pago: "Pago",
  aguardando_retirada_entrega: "Aguardando retirada/entrega",
  em_locacao: "Em locação",
  devolucao_solicitada: "Devolução solicitada",
  devolvido: "Devolvido",
  cancelado: "Cancelado",
  cancelado_expirado: "Expirado",
};

export default function RentalStatusBadge({ status }) {
  return (
    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${STYLES[status] || ""}`}>
      {LABELS[status] || status}
    </span>
  );
}
