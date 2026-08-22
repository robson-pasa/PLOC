const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";

function extrairBairroCidade(address) {
  if (!address) return null;
  const bairro = address.suburb || address.neighbourhood || address.city_district || address.quarter;
  const cidade = address.city || address.town || address.village;
  if (bairro && cidade) return `${bairro}, ${cidade}`;
  return bairro || cidade || null;
}

export async function geocodificarEndereco(endereco) {
  const url = `${NOMINATIM_URL}?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(endereco)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PLOC-App/1.0 (contato via app)" },
  });
  if (!res.ok) throw new Error("Falha ao consultar geocodificação.");
  const data = await res.json();
  if (!data.length) return null;
  return { lat: Number(data[0].lat), lng: Number(data[0].lon), bairro: extrairBairroCidade(data[0].address) };
}

export async function buscarEnderecos(query, limit = 5) {
  const url = `${NOMINATIM_URL}?format=json&limit=${limit}&countrycodes=br&addressdetails=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PLOC-App/1.0 (contato via app)" },
  });
  if (!res.ok) throw new Error("Falha ao consultar endereços.");
  const data = await res.json();
  return data.map((item) => ({
    label: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    bairro: extrairBairroCidade(item.address),
  }));
}

export async function geocodificarReverso(lat, lng) {
  const url = `${NOMINATIM_REVERSE_URL}?format=json&lat=${lat}&lon=${lng}&addressdetails=1`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PLOC-App/1.0 (contato via app)" },
  });
  if (!res.ok) throw new Error("Falha ao consultar localização.");
  const data = await res.json();
  return { label: extrairBairroCidade(data.address) || data.display_name || "Localização atual" };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function arred(v) {
  return Math.round(v * 100) / 100;
}

// Devolve a distância (km) se ela exceder o raio máximo, ou null se estiver dentro do raio (ou sem raio configurado).
export function distanciaExcedeRaio({ origemLat, origemLng, destinoLat, destinoLng, raioMaximoKm }) {
  if (raioMaximoKm == null || destinoLat == null || destinoLng == null) return null;
  const distanciaKm = haversineKm(origemLat, origemLng, destinoLat, destinoLng);
  if (distanciaKm <= Number(raioMaximoKm)) return null;
  return Math.round(distanciaKm * 10) / 10;
}

export function calcularFrete({ origemLat, origemLng, destinoLat, destinoLng, pesoKg, volumeM3, quantidade, config }) {
  const valorBase = Number(config.frete_taxa_base);
  if ([origemLat, origemLng, destinoLat, destinoLng].some((v) => v === null || v === undefined)) {
    return {
      distanciaKm: 0,
      valorBase: arred(valorBase),
      valorDistancia: 0,
      valorPeso: 0,
      valorVolume: 0,
      valor: arred(valorBase),
    };
  }
  const distanciaKm = haversineKm(origemLat, origemLng, destinoLat, destinoLng);
  const valorDistancia = distanciaKm * Number(config.frete_taxa_por_km);
  const valorPeso = pesoKg * quantidade * Number(config.frete_taxa_por_kg);
  const valorVolume = volumeM3 * quantidade * Number(config.frete_taxa_por_m3);
  const valor = valorBase + valorDistancia + valorPeso + valorVolume;
  return {
    distanciaKm: Math.round(distanciaKm * 10) / 10,
    valorBase: arred(valorBase),
    valorDistancia: arred(valorDistancia),
    valorPeso: arred(valorPeso),
    valorVolume: arred(valorVolume),
    valor: arred(valor),
  };
}
