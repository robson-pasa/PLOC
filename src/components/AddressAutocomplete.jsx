import { useEffect, useRef, useState } from "react";
import { MapPin, Loader2, Check } from "lucide-react";
import { apiJson } from "../api.js";

const SEPARADOR_NUMERO = ", nº ";

function separarNumero(enderecoCompleto) {
  if (!enderecoCompleto) return { rua: "", numero: "" };
  const idx = enderecoCompleto.lastIndexOf(SEPARADOR_NUMERO);
  if (idx === -1) return { rua: enderecoCompleto, numero: "" };
  return { rua: enderecoCompleto.slice(0, idx), numero: enderecoCompleto.slice(idx + SEPARADOR_NUMERO.length) };
}

function montarEndereco(rua, numero) {
  return numero.trim() ? `${rua}${SEPARADOR_NUMERO}${numero.trim()}` : rua;
}

export default function AddressAutocomplete({ value, onSelect, label = "Endereço", placeholder = "Rua, bairro, cidade (sem número)" }) {
  const partesIniciais = separarNumero(value?.endereco);
  const [texto, setTexto] = useState(value?.lat ? partesIniciais.rua : value?.endereco || "");
  const [numero, setNumero] = useState(partesIniciais.numero);
  const [ruaSelecionada, setRuaSelecionada] = useState(
    value?.lat ? { label: partesIniciais.rua, lat: value.lat, lng: value.lng, bairro: value.bairro } : null
  );
  const [sugestoes, setSugestoes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aberto, setAberto] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    const partes = separarNumero(value?.endereco);
    setTexto(value?.lat ? partes.rua : value?.endereco || "");
    setNumero(partes.numero);
    setRuaSelecionada(value?.lat ? { label: partes.rua, lat: value.lat, lng: value.lng, bairro: value.bairro } : null);
  }, [value?.endereco, value?.lat, value?.lng]);

  function mudarTexto(novoTexto) {
    setTexto(novoTexto);
    if (ruaSelecionada) {
      setRuaSelecionada(null);
      setNumero("");
      onSelect(null);
    }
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
    setRuaSelecionada(sugestao);
    setNumero("");
    onSelect({ endereco: sugestao.label, lat: sugestao.lat, lng: sugestao.lng, bairro: sugestao.bairro });
  }

  function mudarNumero(novoNumero) {
    setNumero(novoNumero);
    if (!ruaSelecionada) return;
    onSelect({
      endereco: montarEndereco(ruaSelecionada.label, novoNumero),
      lat: ruaSelecionada.lat,
      lng: ruaSelecionada.lng,
      bairro: ruaSelecionada.bairro,
    });
  }

  return (
    <div>
      <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
      <div className="flex gap-2">
        <div className="relative flex-1">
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
          {!loading && ruaSelecionada && <Check className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary" size={16} />}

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
        </div>

        <input
          value={numero}
          onChange={(e) => mudarNumero(e.target.value)}
          placeholder="Número"
          disabled={!ruaSelecionada}
          className="w-24 rounded-lg border border-border bg-surface px-3 py-2 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
        />
      </div>

      <span className="block text-xs text-ink-muted mt-1">
        {ruaSelecionada
          ? "Rua confirmada — complete com o número (opcional, se o local não tiver)."
          : "Digite e escolha uma opção da lista — precisa selecionar pra confirmar a rua."}
      </span>
    </div>
  );
}
