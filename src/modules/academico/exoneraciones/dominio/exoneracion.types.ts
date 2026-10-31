import { alcance_exoneracion, estado_exoneracion } from '@prisma/client';

export { alcance_exoneracion, estado_exoneracion };

export type ResultadoCoberturaExoneracion = 'APLICA' | 'NO_APLICA' | 'NO_VERIFICABLE';

export interface CoberturaExoneracionRespuesta {
  resultado: ResultadoCoberturaExoneracion;
  motivo: string;
  exoneracionId: string | null;
  alcance: alcance_exoneracion | null;
}
