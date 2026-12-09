import { auditLogRepository } from '../repositories/auditLog.repository';
import { AuditLog, AuditPerfilNotificacion } from '../models/AuditLog.model';
import { usuarioSicapRepository } from '../repositories/sicap/usuarioSicap.repository';
import { PERFIL_ADMIN, PERFIL_DELEGACION, PERFIL_MINISTERIO } from '../constants/permisos';

function obtenerPerfilNotificaciones(perfilId: number): AuditPerfilNotificacion | null {
  if (perfilId === PERFIL_ADMIN) return 'ADMIN';
  if (perfilId === PERFIL_MINISTERIO) return 'MINISTERIO';
  if (perfilId === PERFIL_DELEGACION) return 'INTENDENCIA';
  return null;
}

async function obtenerRegionSiAplica(usuarioId: string, perfil: AuditPerfilNotificacion): Promise<number | null> {
  if (perfil !== 'INTENDENCIA') return null;
  const usuario = await usuarioSicapRepository.findByRut(Number(usuarioId));
  return usuario?.reg_usu ?? -1;
}

export const auditService = {
  listar(usuarioId?: string): Promise<AuditLog[]> {
    return usuarioId ? auditLogRepository.findByUsuarioId(usuarioId) : auditLogRepository.findAll();
  },

  async listarNotificaciones(usuarioId: string, perfilId: number): Promise<AuditLog[]> {
    const perfil = obtenerPerfilNotificaciones(perfilId);
    if (!perfil) return [];
    const regionUsuario = await obtenerRegionSiAplica(usuarioId, perfil);
    return auditLogRepository.listarNotificaciones(perfil, regionUsuario);
  },

  async marcarNotificacionesVistas(usuarioId: string, perfilId: number): Promise<{ actualizadas: number }> {
    const perfil = obtenerPerfilNotificaciones(perfilId);
    if (!perfil) return { actualizadas: 0 };
    const regionUsuario = await obtenerRegionSiAplica(usuarioId, perfil);
    const actualizadas = await auditLogRepository.marcarNotificacionesVistas(perfil, regionUsuario);
    return { actualizadas };
  },
};
