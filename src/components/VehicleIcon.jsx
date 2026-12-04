import { Bike, Car, Truck } from "lucide-react";

// Moto e picape não existem na lucide: desenhados no mesmo estilo (traço 2, 24x24).
function Moto({ size = 24, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="5" cy="16" r="3" />
      <circle cx="19" cy="16" r="3" />
      <path d="M5 16h4l3-5h4l3 5" />
      <path d="M12 11 10 7H7" />
      <path d="M16 11l-1-4h3" />
    </svg>
  );
}

function Picape({ size = 24, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2 16V12h11V8h4l3 4h2v4" />
      <path d="M13 8v4" />
      <circle cx="6.5" cy="17" r="2" />
      <circle cx="17.5" cy="17" r="2" />
      <path d="M8.5 17h7" />
    </svg>
  );
}

export const VEICULOS = [
  { valor: "bicicleta", rotulo: "Bicicleta", Icone: Bike },
  { valor: "moto", rotulo: "Moto", Icone: Moto },
  { valor: "carro", rotulo: "Carro", Icone: Car },
  { valor: "pickup", rotulo: "Picape", Icone: Picape },
  { valor: "caminhao", rotulo: "Caminhão", Icone: Truck },
];

export function nomeDoVeiculo(valor) {
  return VEICULOS.find((v) => v.valor === valor)?.rotulo || valor;
}

export default function VehicleIcon({ veiculo, size = 20, className = "" }) {
  const v = VEICULOS.find((x) => x.valor === veiculo);
  if (!v) return null;
  return <v.Icone size={size} className={className} />;
}

// Escolha do veículo em ícones (cadastro do entregador / admin).
export function VehiclePicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Tipo de veículo">
      {VEICULOS.map(({ valor, rotulo, Icone }) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={value === valor}
          onClick={() => onChange(valor)}
          className={`flex flex-col items-center gap-1 rounded-xl border py-3 px-1 text-xs font-semibold transition ${
            value === valor ? "border-accent bg-accent-light text-accent-dark" : "border-border bg-surface text-ink-muted hover:text-ink"
          }`}
        >
          <Icone size={26} />
          {rotulo}
        </button>
      ))}
    </div>
  );
}
