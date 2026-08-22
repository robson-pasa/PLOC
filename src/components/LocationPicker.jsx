import { useState } from "react";
import { MapPin, Navigation, X, Loader2 } from "lucide-react";
import { apiJson } from "../api.js";
import AddressAutocomplete from "./AddressAutocomplete.jsx";

export default function LocationPicker({ value, onChange }) {
  const [aberto, setAberto] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [erro, setErro] = useState("");

  function usarGps() {
    setErro("");
    if (!navigator.geolocation) {
      setErro("Seu navegador não suporta localização por GPS.");
      return;
    }
    setBuscandoGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const { label } = await apiJson(`/frete/reverso?lat=${lat}&lng=${lng}`);
          onChange({ lat, lng, label });
          setAberto(false);
        } catch {
          onChange({ lat, lng, label: "Localização atual" });
          setAberto(false);
        } finally {
          setBuscandoGps(false);
        }
      },
      () => {
        setErro("Não foi possível obter sua localização — verifique a permissão do navegador ou digite o endereço.");
        setBuscandoGps(false);
      }
    );
  }

  function selecionarEndereco(endereco) {
    if (!endereco?.lat) return;
    onChange({ lat: endereco.lat, lng: endereco.lng, label: endereco.bairro || endereco.endereco });
    setAberto(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        className="inline-flex items-center gap-1.5 text-sm font-semibold px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 ring-1 ring-white/30 text-white transition"
      >
        <MapPin size={15} />
        {value?.label || "Definir localização"}
        {value && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            className="ml-1 rounded-full hover:bg-white/20 p-0.5"
          >
            <X size={13} />
          </span>
        )}
      </button>

      {aberto && (
        <div className="absolute z-30 mt-2 w-72 bg-surface border border-border rounded-xl shadow-pop p-3 text-left">
          <button
            type="button"
            onClick={usarGps}
            disabled={buscandoGps}
            className="w-full inline-flex items-center justify-center gap-2 text-sm font-semibold px-3 py-2.5 rounded-lg bg-accent text-white disabled:opacity-50 mb-3"
          >
            {buscandoGps ? <Loader2 size={16} className="animate-spin" /> : <Navigation size={16} />}
            {buscandoGps ? "Localizando..." : "Usar minha localização"}
          </button>

          {erro && <p className="text-xs text-danger mb-2">{erro}</p>}

          <p className="text-xs text-ink-muted mb-1">ou digite seu endereço:</p>
          <AddressAutocomplete value={null} onSelect={selecionarEndereco} label="" placeholder="Bairro, cidade..." />
        </div>
      )}
    </div>
  );
}
