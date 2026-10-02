import { apoderado as ApoderadoModel } from '@prisma/client';

export class ApoderadoEntity implements ApoderadoModel {
  id: string;
  persona_id: string;
}
