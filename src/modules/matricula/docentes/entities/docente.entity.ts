import { docente as DocenteModel } from '@prisma/client';

export class DocenteEntity implements DocenteModel {
  id: string;
  persona_id: string;
  codigo_docente: string;
  fecha_ingreso: Date | null;
  activo: boolean;
}
