import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function Recentralizar({ origem }) {
  const map = useMap();
  useEffect(() => {
    map.setView([origem.lat, origem.lng]);
  }, [origem.lat, origem.lng, map]);
  return null;
}

function CliqueParaRaio({ origem, onChange }) {
  useMapEvents({
    click(e) {
      const distancia = haversineKm(origem.lat, origem.lng, e.latlng.lat, e.latlng.lng);
      onChange(Math.round(distancia * 10) / 10);
    },
  });
  return null;
}

export default function DeliveryRadiusMap({ origem, raioKm, onChange, label = "Raio de entrega (km)" }) {
  if (!origem?.lat) {
    return (
      <div>
        <span className="block text-sm font-semibold text-ink mb-1">{label}</span>
        <p className="text-xs text-ink-muted bg-surface border border-border rounded-lg p-3">
          Selecione um endereço acima pra poder marcar o raio de entrega no mapa.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            step="0.1"
            value={raioKm ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
            placeholder="Sem limite"
            className="w-24 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <span className="text-xs text-ink-muted">km</span>
        </div>
      </div>
      <p className="text-xs text-ink-muted mb-2">
        Clique no mapa pra marcar o ponto mais longe até onde você entrega — o raio é calculado a partir do seu
        endereço. Deixe em branco pra não limitar a distância.
      </p>
      <div className="rounded-lg overflow-hidden border border-border" style={{ height: 260 }}>
        <MapContainer center={[origem.lat, origem.lng]} zoom={12} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Recentralizar origem={origem} />
          <CliqueParaRaio origem={origem} onChange={onChange} />
          <Marker position={[origem.lat, origem.lng]} />
          {raioKm > 0 && <Circle center={[origem.lat, origem.lng]} radius={raioKm * 1000} pathOptions={{ color: "#e11d48" }} />}
        </MapContainer>
      </div>
    </div>
  );
}
