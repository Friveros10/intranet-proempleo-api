import { Router } from 'express';
import { QueryTypes, Transaction } from 'sequelize';
import { z } from 'zod';
import { PERFIL_ADMIN, PERFIL_DELEGACION, PERFIL_MINISTERIO, permisosProempleo } from '../constants/permisos';
import { sequelize } from '../database/sequelize';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePerfilAdmin, requirePermisos } from '../middlewares/rbac.middleware';
import { MenuModel } from '../models/Menu.model';
import { RolMenuModel } from '../models/RolMenu.model';
import { RolSicapModel } from '../models/RolSicap.model';
import { usuarioSicapRepository } from '../repositories/sicap/usuarioSicap.repository';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const idSchema = z.coerce.number().int().min(1).max(2147483647);
const nombreSchema = z.string().trim().min(1).max(50);
const asignables = new Set<string>(permisosProempleo.map(({ codigo }) => codigo).filter((codigo) => codigo !== 'CFG_ROLES' && !codigo.startsWith('USR_') && !codigo.startsWith('POS_')));
const datosSchema = z.object({
  nombre: nombreSchema,
  permisos: z.array(z.string().refine((codigo) => asignables.has(codigo), 'Permiso inválido'))
    .max(asignables.size)
    .transform((codigos) => [...new Set(codigos)]),
});
const reservados = [PERFIL_ADMIN, PERFIL_MINISTERIO, PERFIL_DELEGACION];

router.use(requireAuth, requirePerfilAdmin, requirePermisos('CFG_ROLES'));

router.get('/', asyncHandler(async (_req, res) => {
  const roles = await RolSicapModel.findAll({ where: { est_rol: 'ACTIVO' }, order: [['nom_rol', 'ASC']] });
  const perfiles = await Promise.all(roles.map(async (rol) => ({
    id: rol.corr_rol,
    nombre: rol.nom_rol,
    puedeRenombrar: !reservados.includes(rol.corr_rol),
    puedeEditarPermisos: rol.corr_rol !== PERFIL_ADMIN,
    permisos: await usuarioSicapRepository.getPermisosDePerfil(rol.corr_rol),
  })));
  res.json({ perfiles, catalogo: permisosProempleo.map((permiso) => ({ ...permiso, asignable: asignables.has(permiso.codigo) })) });
}));

async function guardar(id: number | null, datos: z.infer<typeof datosSchema>) {
  if (id === PERFIL_ADMIN) throw new AppError('ADMIN tiene todos los permisos', 409);
  return sequelize.transaction(async (transaction) => {
    // Serializa la asignación de IDs y las escrituras concurrentes a perfiles.
    const [fila] = await sequelize.query<{ maximo: number }>(
      'SELECT COALESCE(MAX(corr_rol), 102) AS maximo FROM dbo.ROLES_proempleo WITH (TABLOCKX, HOLDLOCK)',
      { type: QueryTypes.SELECT, transaction },
    );
    const actual = id === null ? null : await RolSicapModel.findByPk(id, { transaction });
    if (id !== null && actual?.est_rol !== 'ACTIVO') throw new AppError('Perfil no encontrado', 404);

    const nombre = actual && reservados.includes(actual.corr_rol) ? actual.nom_rol : datos.nombre;
    const duplicado = nombre && await RolSicapModel.findOne({ where: { nom_rol: nombre }, transaction });
    if (duplicado && duplicado.corr_rol !== id) throw new AppError('Ya existe un perfil con ese nombre', 409);

    const perfilId = id ?? Math.max(fila.maximo, 102) + 1;
    if (actual) await actual.update({ nom_rol: nombre }, { transaction });
    else await RolSicapModel.create({ corr_rol: perfilId, nom_rol: nombre, est_rol: 'ACTIVO' }, { transaction });
    await guardarPermisos(perfilId, datos.permisos, transaction);
    return perfilId;
  });
}

async function guardarPermisos(id: number, codigos: string[], transaction: Transaction) {
  const menus = await MenuModel.findAll({ where: { cod_men: codigos }, transaction });
  if (menus.length !== codigos.length) throw new AppError('El catálogo de permisos está incompleto', 409);
  const administrados = await MenuModel.findAll({ where: { cod_men: [...asignables] }, transaction });
  await RolMenuModel.destroy({
    where: { corr_rol: id, corr_men: administrados.map((menu) => menu.corr_men) },
    transaction,
  });
  if (menus.length) {
    await RolMenuModel.bulkCreate(menus.map(({ corr_men }) => ({
      corr_rol: id, corr_men, acc_RolMen: 'SI',
    })), { transaction });
  }
}

router.post('/', asyncHandler(async (req, res) => {
  const id = await guardar(null, datosSchema.parse(req.body));
  res.status(201).json({ id });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = await guardar(idSchema.parse(req.params.id), datosSchema.parse(req.body));
  res.json({ id });
}));

export default router;
