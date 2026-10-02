import {
  estudiante as EstudianteModel,
  estado_estudiante,
} from '@prisma/client';

export class EstudianteEntity implements EstudianteModel {
  id: string;
  persona_id: string;
  apoderado_id: string;
  codigo_estudiante: string;
  estado: estado_estudiante;
}
