import { useState } from "react";
import { MapPin, Navigation, X, Loader2 } from "lucide-react";
import { apiJson } from "../api.js";
import AddressAutocomplete from "./AddressAutocomplete.jsx";

function mensagemErroGeo(err) {
  if (err.code === 1) {
    return "Permissão de localização negada. Habilite o acesso à localização deste site nas configurações do navegador, ou digite seu endereço abaixo.";
  }
  if (err.code === 2) {
    return "Não foi possível obter sua localização. Verifique se o GPS/localização do celular está ativado, ou digite seu endereço abaixo.";
  }
  return "A busca por localização demorou demais. Tente de novo ou digite seu endereço abaixo.";
}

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
      (err) => {
        setErro(mensagemErroGeo(err));
        setBuscandoGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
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
        title="Definir localização"
        className="inline-flex items-center gap-1.5 text-sm font-semibold px-2.5 sm:px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 ring-1 ring-white/30 text-white transition max-w-[9rem] sm:max-w-[12rem]"
      >
        <MapPin size={16} className="shrink-0" />
        <span className="hidden sm:inline truncate">{value?.label || "Localização"}</span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            className="shrink-0 rounded-full hover:bg-white/20 p-0.5"
          >
            <X size={13} />
          </span>
        )}
      </button>

      {aberto && (
        <div className="absolute z-50 right-0 mt-2 w-72 bg-surface border border-border rounded-xl shadow-pop p-3 text-left">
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
