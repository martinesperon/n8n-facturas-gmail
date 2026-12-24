// Genera una música ambiental de fondo, 100% sintetizada con ffmpeg
// (libre de derechos: no usa ninguna grabación ni sample de terceros).
//
// Uso (desde la carpeta video/):
//   node musica.mjs            → trabajo/musica.wav (45 s)
//
// Es un "pad" suave: acordes que se funden uno en otro, un bajo y un brillo
// agudo lento, con eco tipo reverb.

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const DURACION = 45;      // segundos
const PASO = 5;           // cada cuánto entra un acorde nuevo
const LARGO = 2 * PASO;   // cada acorde se funde por completo con el siguiente (volumen parejo)

// Cmaj7 → Am7 → Fmaj7 → G6 (tranquila, sin tensión)
const ACORDES = [
  { notas: [261.63, 329.63, 392.0, 493.88], bajo: 130.81 },
  { notas: [220.0, 261.63, 329.63, 392.0], bajo: 110.0 },
  { notas: [174.61, 220.0, 261.63, 329.63], bajo: 87.31 },
  { notas: [196.0, 246.94, 293.66, 440.0], bajo: 98.0 },
];

const f = (n) => n.toFixed(2);

function canal(desafinado) {
  const terminos = [];
  for (let i = -1; i * PASO < DURACION; i++) {
    const { notas, bajo } = ACORDES[(i + ACORDES.length) % ACORDES.length];
    const s = i * PASO;
    // envolvente suave: sube y baja como una campana (sin^2)
    const env = `between(t,${s},${s + LARGO})*pow(sin(PI*(t-${s})/${LARGO}),2)`;
    const voces = notas.map((n) =>
      `0.055*(sin(2*PI*${f(n)}*t)+0.6*sin(2*PI*${f(n * desafinado)}*t)+0.12*sin(2*PI*${f(2 * n)}*t))`);
    voces.push(`0.09*sin(2*PI*${f(bajo)}*t)`);
    // brillo agudo con trémolo lento
    voces.push(`0.012*sin(2*PI*${f(notas[2] * 4)}*t)*(0.5+0.5*sin(2*PI*0.25*t))`);
    terminos.push(`${env}*(${voces.join('+')})`);
  }
  return terminos.join('+');
}

mkdirSync('trabajo', { recursive: true });
const salida = 'trabajo/musica.wav';
execFileSync('ffmpeg', [
  '-v', 'error', '-y',
  '-f', 'lavfi', '-i', `aevalsrc=exprs='${canal(1.004)}|${canal(0.996)}':s=44100:d=${DURACION}`,
  '-af', 'lowpass=f=2600,aecho=0.8:0.6:180|330:0.3|0.2,loudnorm=I=-20:TP=-2:LRA=11',
  '-ar', '44100', salida,
], { stdio: 'inherit' });
console.log(`🎵 ${salida} (${DURACION} s)`);
