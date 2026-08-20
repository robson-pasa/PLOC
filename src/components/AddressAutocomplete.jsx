import { useEffect, useRef, useState } from "react";
import { MapPin, Loader2, Check } from "lucide-react";
import { apiJson } from "../api.js";

export default function AddressAutocomplete({ value, onSelect, label = "Endereço", placeholder = "Rua, número, bairro, cidade" }) {
  const [texto, setTexto] = useState(value?.endereco || "");
  const [sugestoes, setSugestoes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aberto, setAberto] = useState(false);
  const selecionado = !!value?.lat;
  const timeoutRef = useRef(null);

  useEffect(() => {
    setTexto(value?.endereco || "");
  }, [value?.endereco]);

  function mudarTexto(novoTexto) {
    setTexto(novoTexto);
    if (selecionado) onSelect(null);
    clearTimeout(timeoutRef.current);
    if (novoTexto.trim().length < 5) {
      setSugestoes([]);
      return;
    }
    timeoutRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const resultados = await apiJson(`/frete/buscar-endereco?q=${encodeURIComponent(novoTexto)}`);
        setSugestoes(resultados);
        setAberto(true);
      } catch {
        setSugestoes([]);
      } finally {
        setLoading(false);
      }
    }, 400);
  }

  function selecionar(sugestao) {
    setTexto(sugestao.label);
    setSugestoes([]);
    setAberto(false);
    onSelect({ endereco: sugestao.label, lat: sugestao.lat, lng: sugestao.lng });
  }

  return (
    <div className="relative">
      <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" size={16} />
        <input
          value={texto}
          onChange={(e) => mudarTexto(e.target.value)}
          onFocus={() => sugestoes.length && setAberto(true)}
          onBlur={() => setTimeout(() => setAberto(false), 150)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-border bg-surface pl-9 pr-8 py-2 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted animate-spin" size={16} />}
        {!loading && selecionado && <Check className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary" size={16} />}
      </div>

      {aberto && sugestoes.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full bg-surface border border-border rounded-lg shadow-pop max-h-56 overflow-y-auto">
          {sugestoes.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selecionar(s)}
                className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-accent-light"
              >
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <span className="block text-xs text-ink-muted mt-1">
        {selecionado ? "Endereço confirmado." : "Digite e escolha uma opção da lista — precisa selecionar pra confirmar."}
      </span>
    </div>
  );
}
