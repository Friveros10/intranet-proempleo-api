import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { ejecutoresController as controller } from '../controllers/ejecutores.controller';
import {
  guardarEjecutorSchema,
  listarEjecutoresSchema,
  obtenerEjecutorSchema,
} from '../validations/ejecutores.validation';
import {
  ciudadesSchema,
  comunasSchema,
  guardarResponsableSchema,
  responsablesPorRegionSchema,
} from '../validations/intermediarios.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("EJE_VER"), validate(listarEjecutoresSchema), asyncHandler(controller.listar));
router.get('/regiones', requirePermisos("EJE_VER"), asyncHandler(controller.regiones));
router.get('/ciudades', requirePermisos("EJE_VER"), validate(ciudadesSchema), asyncHandler(controller.ciudades));
router.get('/comunas', requirePermisos("EJE_VER"), validate(comunasSchema), asyncHandler(controller.comunas));
router.get('/responsables', requirePermisos("EJE_VER"), validate(responsablesPorRegionSchema), asyncHandler(controller.responsables));
router.post('/responsables', requirePermisos("EJE_RESP"), validate(guardarResponsableSchema), asyncHandler(controller.crearResponsable));
router.post('/', requirePermisos("EJE_CREAR"), validate(guardarEjecutorSchema), asyncHandler(controller.crear));
router.put('/proempleo/:rut', requirePermisos("EJE_EDIT"), validate(obtenerEjecutorSchema), validate(guardarEjecutorSchema), asyncHandler(controller.actualizar));
router.get('/:rut', requirePermisos("EJE_VER"), validate(obtenerEjecutorSchema), asyncHandler(controller.obtener));

export default router;
