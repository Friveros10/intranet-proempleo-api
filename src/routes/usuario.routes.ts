import { Router } from 'express';
import { usuarioController } from '../controllers/usuario.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePerfilAdmin, requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { actualizarDatosPersonalesSchema, cambiarClaveSchema, crearUsuarioSchema, listarUsuariosSchema, usuarioPorRutSchema } from '../validations/usuario.validation';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth);

// Autogestión: cualquier usuario autenticado puede ver/editar su propio perfil
router.get('/perfil', asyncHandler(usuarioController.obtenerPerfil));
router.put('/perfil', validate(actualizarDatosPersonalesSchema), asyncHandler(usuarioController.actualizarPerfil));
router.put('/perfil/clave', validate(cambiarClaveSchema), asyncHandler(usuarioController.cambiarClave));

router.use(requirePerfilAdmin);

// Administración de cuentas.
router.get('/', requirePermisos("USR_VER"), validate(listarUsuariosSchema), asyncHandler(usuarioController.listar));
router.post('/', requirePermisos("USR_CREAR"), validate(crearUsuarioSchema), asyncHandler(usuarioController.crear));
router.get('/catalogos/roles', requirePermisos("USR_CREAR", "USR_ASIG"), asyncHandler(usuarioController.listarRoles));
router.delete('/:rut', requirePermisos("USR_ELIM"), validate(usuarioPorRutSchema), asyncHandler(usuarioController.desactivar));
router.put('/:rut/resetear-clave', requirePermisos("USR_CLAVE"), validate(usuarioPorRutSchema), asyncHandler(usuarioController.resetearClave));

export default router;
