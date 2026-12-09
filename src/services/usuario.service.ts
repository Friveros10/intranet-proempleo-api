import { usuarioSicapRepository, AlcanceUsuarios } from "../repositories/sicap/usuarioSicap.repository";
import { RolSicapModel } from "../models/RolSicap.model";
import {
  toSafeUsuarioSicap,
  UsuarioSicapModel,
} from "../models/UsuarioSicap.model";
import { AppError } from "../utils/AppError";
import { parseRut } from "../utils/rut";
import { compararClaveUsuario, hashClaveUsuario } from "../utils/password";
import { loginAttemptsTracker } from "../utils/loginAttempts";

import {
  ActualizarDatosPersonalesInput,
  CambiarClaveInput,
  CrearUsuarioInput,
} from "../validations/usuario.validation";

// Quita tildes/espacios y deja solo caracteres alfabéticos en minúsculas
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase();
}

// log_usu = primera letra del nombre + apellido paterno completo + primera letra del apellido materno
function generarLogUsuBase(
  nom_usu: string,
  pat_usu: string,
  mat_usu: string,
): string {
  const nombre = normalizar(nom_usu);
  const paterno = normalizar(pat_usu);
  const materno = normalizar(mat_usu);
  return `${nombre.charAt(0)}${paterno}${materno.charAt(0)}`;
}

// cla_usu (clave temporal) = primeros 4 dígitos del RUT + iniciales de nombre, apellido paterno y materno
function generarClaveTemporal(
  rut_usu: number,
  nom_usu: string,
  pat_usu: string,
  mat_usu: string,
): string {
  const nombre = normalizar(nom_usu);
  const paterno = normalizar(pat_usu);
  const materno = normalizar(mat_usu);
  const prefijoRut = String(rut_usu).slice(0, 4);
  return `${prefijoRut}${nombre.charAt(0)}${paterno.charAt(0)}${materno.charAt(0)}`;
}

async function generarLoginUnico(base: string): Promise<string> {
  let candidato = base.slice(0, 50);
  let sufijo = 1;
  while (await usuarioSicapRepository.existeLogin(candidato)) {
    sufijo += 1;
    const textoSufijo = String(sufijo);
    candidato = `${base.slice(0, 50 - textoSufijo.length)}${textoSufijo}`;
  }
  return candidato;
}

function usuarioSeguro(usuario: UsuarioSicapModel) {
  return toSafeUsuarioSicap(usuario.get({ plain: true }));
}

export const usuarioService = {
  async listar(page = 1, alcance?: AlcanceUsuarios) {
    return usuarioSicapRepository.listar(page, alcance);
  },

  async desactivar(rutUsuario: number, alcance?: AlcanceUsuarios) {
    if (await usuarioSicapRepository.desactivar(rutUsuario, alcance)) return true;
    const usuario = await usuarioSicapRepository.findByRut(rutUsuario);
    if (!usuario) throw new AppError("Usuario no encontrado", 404);
    if (alcance && (usuario.corr_rol !== alcance.corr_rol || usuario.reg_usu !== alcance.reg_usu)) {
      throw new AppError("Usuario fuera de su perfil o región", 403);
    }
    if (usuario.est_usu !== "INACTIVO") throw new AppError("Solo se puede desactivar un usuario activo", 409);
    return false;
  },

  async resetearClave(rutUsuario: number, alcance?: AlcanceUsuarios) {
    if (!await usuarioSicapRepository.cambiarClave(rutUsuario, "Proempleo.2027", undefined, alcance)) {
      throw new AppError("Usuario no encontrado", 404);
    }
    loginAttemptsTracker.resetear(rutUsuario);
  },

  async listarRoles(perfilId?: number) {
    return RolSicapModel.findAll({
      where: { est_rol: "ACTIVO", ...(perfilId === undefined ? {} : { corr_rol: perfilId }) },
      order: [["nom_rol", "ASC"]],
    });
  },

  async crear(data: CrearUsuarioInput, rutAdmin: number) {
    const { cuerpo: rut_usu, dv: dig_usu } = parseRut(data.rut);

    const existente = await usuarioSicapRepository.findByRut(rut_usu);
    if (existente) {
      throw new AppError("El usuario ya existe", 409);
    }

    const rol = await RolSicapModel.findByPk(data.corr_rol);
    if (rol?.est_rol !== "ACTIVO") {
      throw new AppError("El perfil seleccionado no es válido", 400);
    }

    const logUsuBase = generarLogUsuBase(
      data.nom_usu,
      data.pat_usu,
      data.mat_usu,
    );
    const log_usu = await generarLoginUnico(logUsuBase);
    const cla_usu = generarClaveTemporal(
      rut_usu,
      data.nom_usu,
      data.pat_usu,
      data.mat_usu,
    );

    const usuarioAdmin = await usuarioSicapRepository.findByRut(rutAdmin);

    await usuarioSicapRepository.crear({
      rut_usu,
      dig_usu,
      nom_usu: data.nom_usu,
      pat_usu: data.pat_usu,
      mat_usu: data.mat_usu,
      ema_usu: data.ema_usu,
      reg_usu: data.reg_usu,
      corr_rol: data.corr_rol,
      log_usu,
      cla_usu,
      usu_cre: usuarioAdmin?.log_usu ?? String(rutAdmin),
    });

    const creado = await usuarioSicapRepository.findByRut(rut_usu);
    return creado ? usuarioSeguro(creado) : null;
  },

  async obtenerPerfil(rutUsuario: number) {
    const usuario = await usuarioSicapRepository.findByRut(rutUsuario);
    if (!usuario) {
      throw new AppError("Usuario no encontrado", 404);
    }
    return usuarioSeguro(usuario);
  },

  async actualizarPerfil(
    rutUsuario: number,
    data: ActualizarDatosPersonalesInput,
  ) {
    const usuario = await usuarioSicapRepository.findByRut(rutUsuario);
    if (!usuario) {
      throw new AppError("Usuario no encontrado", 404);
    }

    if (data.ema_usu && usuario.ema_usu?.trim()) {
      throw new AppError("El perfil ya tiene un correo electrónico registrado", 409);
    }

    const guardado = await usuarioSicapRepository.actualizarDatosPersonales(rutUsuario, {
      dir_usu: data.dir_usu ?? null,
      ciu_usu: data.ciu_usu ?? null,
      com_usu: data.com_usu ?? null,
    }, data.ema_usu ? { nuevo: data.ema_usu, anterior: usuario.ema_usu } : undefined);
    if (!guardado) {
      throw new AppError("El perfil cambió. Vuelve a cargarlo antes de guardar.", 409);
    }

    const actualizado = await usuarioSicapRepository.findByRut(rutUsuario);
    return { anterior: usuarioSeguro(usuario), actualizado: actualizado ? usuarioSeguro(actualizado) : null };
  },

  async cambiarClave(rutUsuario: number, data: CambiarClaveInput) {
    const usuario = await usuarioSicapRepository.findByRut(rutUsuario);
    if (!usuario) {
      throw new AppError("Usuario no encontrado", 404);
    }

    const claveValida = await compararClaveUsuario(
      data.claveActual,
      usuario.cla_usu,
    );
    if (!claveValida) {
      throw new AppError("La contraseña actual no es correcta", 400);
    }

    const hash = await hashClaveUsuario(data.claveNueva);
    if (!await usuarioSicapRepository.cambiarClave(rutUsuario, hash, usuario.cla_usu)) {
      throw new AppError("La contraseña o el estado del usuario cambió. Intenta nuevamente.", 409);
    }
  },
};
