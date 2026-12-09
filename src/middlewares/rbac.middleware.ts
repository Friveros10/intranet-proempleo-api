import { RequestHandler } from 'express';
import { PERFIL_ADMIN } from '../constants/permisos';
import { AppError } from '../utils/AppError';

export function requirePermisos(...permisos: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('No autenticado', 401));
    if (!permisos.some((permiso) => req.user?.permisos?.includes(permiso))) {
      return next(new AppError('No tiene permisos suficientes', 403));
    }
    next();
  };
}

export const requirePerfilAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.perfilId !== PERFIL_ADMIN) {
    return next(new AppError('La administración de perfiles es exclusiva de ADMIN', 403));
  }
  next();
};
