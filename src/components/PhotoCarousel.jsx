import { useState } from "react";
import { Package, ChevronLeft, ChevronRight } from "lucide-react";

export default function PhotoCarousel({ fotos = [] }) {
  const [index, setIndex] = useState(0);

  if (!fotos.length) {
    return (
      <div className="aspect-square w-full rounded-2xl bg-accent-light flex items-center justify-center">
        <Package className="text-accent" size={56} />
      </div>
    );
  }

  const foto = fotos[index];

  return (
    <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-accent-light">
      <img src={`/api/uploads/${foto.path}`} alt="" className="w-full h-full object-cover" />
      {fotos.length > 1 && (
        <>
          <button
            onClick={() => setIndex((i) => (i - 1 + fotos.length) % fotos.length)}
            className="absolute left-2 top-1/2 -translate-y-1/2 bg-surface/80 hover:bg-surface rounded-full p-1.5"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={() => setIndex((i) => (i + 1) % fotos.length)}
            className="absolute right-2 top-1/2 -translate-y-1/2 bg-surface/80 hover:bg-surface rounded-full p-1.5"
          >
            <ChevronRight size={18} />
          </button>
          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
            {fotos.map((f, i) => (
              <span key={f.id} className={`w-1.5 h-1.5 rounded-full ${i === index ? "bg-accent" : "bg-surface/70"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
