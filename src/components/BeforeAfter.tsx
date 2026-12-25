import React from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import {
  SLIDER_INITIAL_PERCENT,
  sliderPercentFromClientX,
  sliderPercentFromStep
} from '../lib/beforeAfter';

interface BeforeAfterProps {
  /** Foto original del cliente («Antes»). */
  beforeSrc: string;
  /** Imagen generada por la IA («Después»). */
  afterSrc: string;
  beforeAlt?: string;
  afterAlt?: string;
  beforeLabel?: string;
  afterLabel?: string;
  initialPosition?: number;
  className?: string;
}

// Comparador antes/después reutilizable: la foto original llena el marco
// y la generada se revela desde la izquierda con una cortina (clip-path)
// que sigue al puntero. Funciona con ratón y con el dedo (pointer events
// con captura), parte del 50 % y también responde al teclado (flechas)
// al tener foco. No hace ninguna llamada: trabaja sobre imágenes ya
// generadas, así que convive sin fricción con la caché de try-ons.
export function BeforeAfter({
  beforeSrc,
  afterSrc,
  beforeAlt = 'Tu Foto Original',
  afterAlt = 'Nuevo Look IA',
  beforeLabel = 'Antes',
  afterLabel = 'Después',
  initialPosition = SLIDER_INITIAL_PERCENT,
  className = ''
}: BeforeAfterProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const [position, setPosition] = React.useState(initialPosition);

  // Si cambia la imagen generada (otro look, otra perspectiva), la
  // cortina vuelve al centro para que la comparación empiece equilibrada.
  React.useEffect(() => {
    setPosition(initialPosition);
  }, [afterSrc, initialPosition]);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPosition(sliderPercentFromClientX(clientX, rect.left, rect.width));
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      aria-label="Comparar antes y después"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      aria-valuetext={`${Math.round(position)} % del nuevo look visible`}
      tabIndex={0}
      className={`relative w-full h-full cursor-ew-resize touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${className}`}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setPosition((p) => sliderPercentFromStep(p, -4));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setPosition((p) => sliderPercentFromStep(p, 4));
        }
      }}
    >
      <img
        src={beforeSrc}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
        alt={beforeAlt}
        draggable={false}
      />
      <img
        src={afterSrc}
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none will-change-[clip-path]"
        alt={afterAlt}
        draggable={false}
      />

      {/* Etiquetas discretas abajo, sobre la ropa: nunca tapan pelo ni cara */}
      <div className="absolute bottom-2.5 left-3 bg-black/65 backdrop-blur-sm text-primary px-2 py-0.5 rounded text-[10px] font-label uppercase tracking-wider font-bold pointer-events-none">
        {afterLabel}
      </div>
      <div className="absolute bottom-2.5 right-3 bg-black/65 backdrop-blur-sm text-white/90 px-2 py-0.5 rounded text-[10px] font-label uppercase tracking-wider font-bold pointer-events-none">
        {beforeLabel}
      </div>

      <div
        style={{ left: `${position}%` }}
        className="absolute inset-y-0 w-0.5 bg-primary shadow-[0_0_12px_rgba(233,193,118,0.9)] pointer-events-none z-20 will-change-[left]"
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-xl border-2 border-black">
          <ChevronsLeftRight size={16} />
        </div>
      </div>
    </div>
  );
}
