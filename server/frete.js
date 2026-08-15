const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export async function geocodificarEndereco(endereco) {
  const url = `${NOMINATIM_URL}?format=json&limit=1&q=${encodeURIComponent(endereco)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PLOC-App/1.0 (contato via app)" },
  });
  if (!res.ok) throw new Error("Falha ao consultar geocodificação.");
  const data = await res.json();
  if (!data.length) return null;
  return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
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

export function calcularFrete({ origemLat, origemLng, destinoLat, destinoLng, pesoKg, volumeM3, quantidade, config }) {
  if ([origemLat, origemLng, destinoLat, destinoLng].some((v) => v === null || v === undefined)) {
    return { distanciaKm: 0, valor: Number(config.frete_taxa_base) };
  }
  const distanciaKm = haversineKm(origemLat, origemLng, destinoLat, destinoLng);
  const valor =
    Number(config.frete_taxa_base) +
    distanciaKm * Number(config.frete_taxa_por_km) +
    pesoKg * quantidade * Number(config.frete_taxa_por_kg) +
    volumeM3 * quantidade * Number(config.frete_taxa_por_m3);
  return { distanciaKm: Math.round(distanciaKm * 10) / 10, valor: Math.round(valor * 100) / 100 };
}
