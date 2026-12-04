import { MapContainer, TileLayer, Circle, CircleMarker, Polyline } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const COR_RETIRADA = "#FF6A2B"; // accent
const COR_ENTREGA = "#0E7C86"; // secondary

// Mapa de uma entrega: retirada (laranja) -> entrega (verde). Aproximado =
// só as regiões (círculos), antes de o entregador aceitar.
export default function DeliveryRouteMap({ mapa, altura = 170 }) {
  if (!mapa) return null;
  const { origem, destino, aproximado, raioM } = mapa;
  const limites = [
    [origem.lat, origem.lng],
    [destino.lat, destino.lng],
  ];

  return (
    <div className="rounded-lg overflow-hidden border border-border relative z-0">
      <MapContainer
        bounds={limites}
        boundsOptions={{ padding: [28, 28], maxZoom: 15 }}
        style={{ height: altura, width: "100%" }}
        scrollWheelZoom={false}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Polyline positions={limites} pathOptions={{ color: "#16305A", weight: 3, dashArray: "6 8", opacity: 0.7 }} />
        {aproximado ? (
          <>
            <Circle center={limites[0]} radius={raioM} pathOptions={{ color: COR_RETIRADA, fillColor: COR_RETIRADA, fillOpacity: 0.25, weight: 2 }} />
            <Circle center={limites[1]} radius={raioM} pathOptions={{ color: COR_ENTREGA, fillColor: COR_ENTREGA, fillOpacity: 0.25, weight: 2 }} />
          </>
        ) : (
          <>
            <CircleMarker center={limites[0]} radius={8} pathOptions={{ color: "#fff", fillColor: COR_RETIRADA, fillOpacity: 1, weight: 3 }} />
            <CircleMarker center={limites[1]} radius={8} pathOptions={{ color: "#fff", fillColor: COR_ENTREGA, fillOpacity: 1, weight: 3 }} />
          </>
        )}
      </MapContainer>
      <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11px] text-ink-muted bg-surface">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: COR_RETIRADA }} /> Retirada
          <span className="w-2.5 h-2.5 rounded-full ml-2" style={{ background: COR_ENTREGA }} /> Entrega
        </span>
        <span>
          {mapa.distanciaKm} km em linha reta{aproximado ? " · região aproximada" : ""}
        </span>
      </div>
    </div>
  );
}
