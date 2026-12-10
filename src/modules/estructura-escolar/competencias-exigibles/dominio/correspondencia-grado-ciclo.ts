export interface GradoResumen {
  nombre: string;
  edad_inferior?: number | null;
}

/**
 * Determina si una competencia (según su campo `ciclo`: 'Todos los grados', nombre exacto de grado
 * o ciclo educativo 'VI'/'VII'/'V') aplica a un grado escolar concreto.
 */
export function competenciaAplicaAGrado(ciclo: string, grado: GradoResumen): boolean {
  const cicloNorm = ciclo.trim().toUpperCase();
  const gradoNorm = grado.nombre.trim().toUpperCase();

  if (cicloNorm === 'TODOS' || cicloNorm === 'TODOS LOS GRADOS') {
    return true;
  }

  if (cicloNorm === gradoNorm) {
    return true;
  }

  const numeroGrado = extraerNumeroGrado(gradoNorm, grado.edad_inferior);

  if (cicloNorm === 'VI' || cicloNorm === 'CICLO VI') {
    return numeroGrado === 1 || numeroGrado === 2;
  }

  if (cicloNorm === 'VII' || cicloNorm === 'CICLO VII') {
    return numeroGrado === 3 || numeroGrado === 4 || numeroGrado === 5;
  }

  return false;
}

function extraerNumeroGrado(gradoNorm: string, edadInferior?: number | null): number | null {
  const match = gradoNorm.match(/^([1-5])\b|([1-5])(?:RO|DO|TO|ER|º|\.)/);
  if (match) {
    const digito = match[1] ?? match[2];
    return Number(digito);
  }
  if (typeof edadInferior === 'number' && edadInferior >= 11 && edadInferior <= 15) {
    return edadInferior - 10;
  }
  return null;
}
