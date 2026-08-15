import { useState } from "react";
import { Copy, Check } from "lucide-react";

export default function PixQrDisplay({ qrCodeBase64, qrCodeTexto }) {
  const [copiado, setCopiado] = useState(false);

  function copiar() {
    navigator.clipboard?.writeText(qrCodeTexto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <div className="bg-surface border border-border rounded-2xl p-5 text-center">
      <p className="text-sm font-semibold text-ink mb-3">Escaneie o QR Code para pagar com PIX</p>
      {qrCodeBase64 && <img src={qrCodeBase64} alt="QR Code PIX" className="mx-auto w-56 h-56 rounded-lg border border-border" />}
      <p className="text-xs text-ink-muted mt-3 mb-2">ou copie o código:</p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={qrCodeTexto || ""}
          className="flex-1 text-xs bg-bg border border-border rounded-lg px-2 py-2 text-ink-muted truncate"
        />
        <button
          onClick={copiar}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-accent text-white shrink-0"
        >
          {copiado ? <Check size={14} /> : <Copy size={14} />}
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
    </div>
  );
}
