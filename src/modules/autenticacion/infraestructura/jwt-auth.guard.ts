import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * @description Guard de autenticación para proteger endpoints con JWT.
 * Utiliza la estrategia 'jwt' registrada en Passport.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
