import { MessageCircle } from "lucide-react";

function montarLinkWhatsApp(telefone) {
  const digitos = String(telefone || "").replace(/\D/g, "");
  if (!digitos) return null;
  const comDdi = digitos.startsWith("55") ? digitos : `55${digitos}`;
  return `https://wa.me/${comDdi}`;
}

export default function WhatsAppLink({ telefone, texto = "Falar no WhatsApp", className = "" }) {
  const link = montarLinkWhatsApp(telefone);
  if (!link) return null;
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-sm font-semibold text-secondary ${className}`}
    >
      <MessageCircle size={15} />
      {texto}
    </a>
  );
}
