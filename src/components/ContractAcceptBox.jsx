import { FileText } from "lucide-react";

export default function ContractAcceptBox({
  contratoTexto,
  aceito,
  onChange,
  titulo = "Contrato de locação",
  textoAceite = "Li e aceito o contrato de locação deste produto, em especial as cláusulas em destaque, incluindo a responsabilidade por danos ao item e por acidentes durante o período alugado.",
}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink mb-2">
        <FileText size={16} className="text-accent" />
        {titulo}
      </p>
      <div className="max-h-72 overflow-y-auto text-sm text-ink-muted whitespace-pre-line border border-border rounded-lg p-3 mb-3 bg-bg">
        {contratoTexto || "Este produto não tem um contrato específico cadastrado."}
      </div>
      <label className="flex items-start gap-2 text-sm text-ink cursor-pointer">
        <input type="checkbox" checked={aceito} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
        {textoAceite}
      </label>
    </div>
  );
}
