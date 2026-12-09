// Fondos de ambiente de las escenas, dibujados con formas SVG (sin imágenes externas). Son
// decorativos: el lugar se anuncia con la etiqueta de la escena. `FondoPantalla` pone uno de
// ellos detrás de toda una pantalla, quieto y velado para que el texto se lea.

import type { ReactNode } from 'react';
import type { Lugar } from '../../run';

const ANCHO = 390;
const ALTO = 420;

function Casino() {
  return (
    <>
      <rect width={ANCHO} height={ALTO} fill="#1a1328" />
      <rect y={330} width={ANCHO} height={90} fill="#120d1c" />
      {/* Todo un poco más abajo: el rótulo no queda tapado por las etiquetas de arriba. */}
      <g transform="translate(0 30)">
        {/* Rótulo de neón con bombillas */}
        <rect x={95} y={84} width={200} height={44} rx={10} fill="none" stroke="#f2b544" strokeWidth={2.5} />
        <text x={195} y={114} textAnchor="middle" fill="#f2b544" fontFamily="Space Grotesk, sans-serif" fontWeight={700} fontSize={22} letterSpacing={4}>
          CASINO
        </text>
        {Array.from({ length: 11 }, (_, i) => (
          <circle key={i} className="luz-ambiente" cx={100 + i * 19} cy={78} r={2.5} fill="#ffd27a" style={{ animationDelay: `${(i % 3) * 0.4}s` }} />
        ))}
        {/* Máquinas tragaperras */}
        {[22, 112, 202, 292].map((x, i) => (
          <g key={x}>
            <rect x={x} y={170} width={76} height={150} rx={10} fill="#2e2640" stroke="#9a5bd6" strokeWidth={2} />
            <rect x={x + 10} y={190} width={56} height={34} rx={4} fill="#0e1320" />
            {[0, 1, 2].map((j) => (
              <circle key={j} cx={x + 20 + j * 18} cy={207} r={6} fill={['#e5484d', '#f2b544', '#4caf50'][(i + j) % 3]} />
            ))}
            <rect x={x + 18} y={240} width={40} height={8} rx={4} fill="#1a1328" />
            <line x1={x + 76} y1={200} x2={x + 86} y2={180} stroke="#9aa6bd" strokeWidth={3} strokeLinecap="round" />
            <circle cx={x + 87} cy={177} r={5} fill="#e5484d" />
          </g>
        ))}
      </g>
    </>
  );
}

function Almacen() {
  return (
    <>
      <rect width={ANCHO} height={ALTO} fill="#141b24" />
      <rect y={320} width={ANCHO} height={100} fill="#0f141b" />
      {/* Lámpara colgante y su luz */}
      <line x1={250} y1={0} x2={250} y2={60} stroke="#3a4658" strokeWidth={2} />
      <path d="M232 60h36l14 20h-64z" fill="#3a4658" />
      <path d="M218 80h64l70 240H148z" fill="#f2b544" opacity={0.07} />
      {/* Estanterías con cajas */}
      {[110, 190, 270].map((y) => (
        <rect key={y} x={16} y={y} width={180} height={6} fill="#3a4658" />
      ))}
      <rect x={16} y={100} width={6} height={225} fill="#3a4658" />
      <rect x={190} y={100} width={6} height={225} fill="#3a4658" />
      {[
        [26, 72, 50, 38],
        [82, 82, 40, 28],
        [130, 66, 54, 44],
        [30, 154, 60, 36],
        [100, 160, 44, 30],
        [150, 148, 36, 42],
        [28, 232, 46, 38],
        [80, 240, 70, 30],
      ].map(([x, y, w, h]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={w} height={h} rx={3} fill="#5a4a33" stroke="#7a6446" strokeWidth={1.5} />
          <line x1={x} y1={(y ?? 0) + (h ?? 0) / 2} x2={(x ?? 0) + (w ?? 0)} y2={(y ?? 0) + (h ?? 0) / 2} stroke="#7a6446" strokeWidth={1} />
        </g>
      ))}
      {/* Armario de Poké Balls */}
      <rect x={250} y={170} width={110} height={150} rx={6} fill="#1d2633" stroke="#2e4a6a" strokeWidth={2} />
      {[0, 1, 2].map((f) =>
        [0, 1, 2].map((c) => (
          <g key={`${f}-${c}`}>
            <circle cx={275 + c * 30} cy={200 + f * 42} r={10} fill="#e9edf5" />
            <path d={`M${265 + c * 30} ${200 + f * 42}a10 10 0 0 1 20 0z`} fill="#e5484d" />
          </g>
        )),
      )}
    </>
  );
}

function Laboratorio() {
  return (
    <>
      <rect width={ANCHO} height={ALTO} fill="#101827" />
      <rect y={300} width={ANCHO} height={120} fill="#0d1522" />
      {/* Tuberías */}
      <path d="M0 40h390M0 52h390" stroke="#2e4a6a" strokeWidth={4} />
      <path d="M60 52v44M180 52v44M300 52v44" stroke="#2e4a6a" strokeWidth={4} />
      {/* Tanques con Pokémon de ojos rojos */}
      {[24, 144, 264].map((x, i) => (
        <g key={x}>
          <rect x={x} y={96} width={102} height={204} rx={14} fill="#13233a" stroke="#2e4a6a" strokeWidth={2} />
          <rect x={x + 6} y={140} width={90} height={154} rx={10} fill="#1d4a5a" opacity={0.55} />
          {i < 2 && (
            <g>
              <circle cx={x + 40} cy={190} r={4} fill="#e5484d" />
              <circle cx={x + 62} cy={190} r={4} fill="#e5484d" />
            </g>
          )}
          {[0, 1, 2].map((b) => (
            <circle key={b} className="burbuja" cx={x + 24 + b * 26} cy={270 - b * 30} r={3 + b} fill="#9be0f0" opacity={0.4} style={{ animationDelay: `${b * 0.7}s` }} />
          ))}
          <rect x={x + 30} y={300} width={42} height={20} fill="#2e4a6a" />
        </g>
      ))}
    </>
  );
}

function Despacho() {
  return (
    <>
      <rect width={ANCHO} height={ALTO} fill="#1c1510" />
      <rect y={310} width={ANCHO} height={110} fill="#140f0b" />
      {/* Ventanal con la ciudad de noche */}
      <rect x={30} y={40} width={330} height={180} rx={4} fill="#0e1320" stroke="#5a4a33" strokeWidth={6} />
      <line x1={195} y1={40} x2={195} y2={220} stroke="#5a4a33" strokeWidth={4} />
      {[
        [40, 150, 34, 70],
        [80, 120, 28, 100],
        [116, 160, 40, 60],
        [210, 110, 36, 110],
        [254, 140, 30, 80],
        [292, 125, 44, 95],
      ].map(([x, y, w, h]) => (
        <rect key={`${x}`} x={x} y={y} width={w} height={h} fill="#1d2633" />
      ))}
      {[
        [48, 160],
        [90, 132],
        [92, 160],
        [220, 125],
        [222, 150],
        [300, 140],
        [316, 170],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={6} height={6} fill="#f2b544" opacity={0.7} />
      ))}
      <circle cx={320} cy={70} r={14} fill="#e9edf5" opacity={0.8} />
      {/* Escritorio y sillón */}
      <rect x={150} y={230} width={90} height={60} rx={10} fill="#3a2a1d" />
      <rect x={40} y={270} width={310} height={22} rx={4} fill="#5a3f28" />
      <rect x={60} y={292} width={18} height={40} fill="#4a3322" />
      <rect x={312} y={292} width={18} height={40} fill="#4a3322" />
      <rect x={250} y={258} width={36} height={12} rx={2} fill="#e5484d" />
    </>
  );
}

function Calle() {
  return (
    <>
      <defs>
        <linearGradient id="cielo-amanecer" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d2a48" />
          <stop offset="0.6" stopColor="#5a3f5a" />
          <stop offset="1" stopColor="#c9785a" />
        </linearGradient>
      </defs>
      <rect width={ANCHO} height={ALTO} fill="url(#cielo-amanecer)" />
      <circle cx={300} cy={270} r={40} fill="#f2b544" opacity={0.8} />
      {[
        [0, 150, 70],
        [64, 110, 60],
        [118, 170, 80],
        [200, 90, 74],
        [270, 140, 60],
        [326, 120, 64],
      ].map(([x, y, w]) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={330 - (y ?? 0)} fill="#141b2a" />
          {Array.from({ length: 4 }, (_, f) => (
            <rect key={f} x={(x ?? 0) + 10} y={(y ?? 0) + 16 + f * 34} width={10} height={12} fill="#f2b544" opacity={f % 2 ? 0.25 : 0.5} />
          ))}
        </g>
      ))}
      <rect y={330} width={ANCHO} height={90} fill="#0e1320" />
      <rect y={330} width={ANCHO} height={6} fill="#2a3650" />
      {/* Farola */}
      <rect x={60} y={200} width={6} height={130} fill="#2a3650" />
      <path d="M50 200h26l-4-16H54z" fill="#2a3650" />
      <circle cx={63} cy={206} r={5} fill="#ffd27a" opacity={0.6} />
    </>
  );
}

/** El escondite del protagonista (guarida y colección): sótano de ladrillo con lámpara, mesa con un plano y caja fuerte. */
function Escondite() {
  return (
    <>
      <rect width={ANCHO} height={ALTO} fill="#17141c" />
      {/* Pared de ladrillo */}
      {Array.from({ length: 11 }, (_, f) =>
        Array.from({ length: 7 }, (_, c) => (
          <rect key={`${f}-${c}`} x={c * 64 - (f % 2) * 32 + 2} y={f * 28 + 2} width={60} height={24} rx={2} fill="#221c26" />
        )),
      )}
      <rect y={318} width={ANCHO} height={102} fill="#110e14" />
      {/* Lámpara colgante y su luz */}
      <line x1={150} y1={0} x2={150} y2={70} stroke="#3a3346" strokeWidth={2} />
      <path d="M132 70h36l14 20h-64z" fill="#3a3346" />
      <path d="M118 90h64l90 230H28z" fill="#f2b544" opacity={0.06} />
      {/* Plano clavado en la pared */}
      <rect x={42} y={110} width={120} height={84} rx={3} fill="#2c3a52" transform="rotate(-3 102 152)" />
      <path d="M58 170l26-30 22 18 34-34" fill="none" stroke="#9aa6bd" strokeWidth={2} strokeDasharray="5 4" />
      <circle cx={140} cy={124} r={5} fill="#e5484d" />
      {/* Mesa con un plano desplegado */}
      <rect x={40} y={262} width={220} height={14} rx={3} fill="#4a3322" />
      <rect x={58} y={276} width={12} height={44} fill="#3a2a1d" />
      <rect x={230} y={276} width={12} height={44} fill="#3a2a1d" />
      <path d="M80 262l12-20h96l12 20z" fill="#c7d0e0" opacity={0.25} />
      {/* Caja fuerte */}
      <rect x={286} y={196} width={86} height={124} rx={6} fill="#2a3040" stroke="#3a4658" strokeWidth={3} />
      <circle cx={329} cy={250} r={18} fill="#1d2230" stroke="#9aa6bd" strokeWidth={2} />
      <line x1={329} y1={250} x2={329} y2={236} stroke="#f2b544" strokeWidth={3} strokeLinecap="round" />
      <rect x={300} y={290} width={58} height={6} rx={3} fill="#3a4658" />
    </>
  );
}

/** Lugar de una escena o el escondite, que solo es fondo de pantalla (guarida y colección). */
export type LugarFondo = Lugar | 'escondite';

const DIBUJOS: Record<LugarFondo, () => ReactNode> = {
  casino: Casino,
  almacén: Almacen,
  laboratorio: Laboratorio,
  despacho: Despacho,
  calle: Calle,
  escondite: Escondite,
};

/**
 * Fondo de ambiente fijo detrás de toda la pantalla, atenuado con un velo oscuro para que el
 * texto mantenga buen contraste. Siempre quieto: sin las luces ni las burbujas animadas.
 */
export function FondoPantalla({ lugar, clase }: { lugar: LugarFondo; clase?: string }) {
  return (
    <div className={`fondo-pantalla${clase ? ` ${clase}` : ''}`} aria-hidden="true">
      <FondoLugar lugar={lugar} />
    </div>
  );
}

/** Fondo dibujado del lugar; ocupa todo su contenedor. */
export function FondoLugar({ lugar }: { lugar: LugarFondo }) {
  const Dibujo = DIBUJOS[lugar];
  return (
    <svg className="fondo-lugar" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" data-lugar={lugar}>
      <Dibujo />
    </svg>
  );
}
