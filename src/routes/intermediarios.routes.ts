import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { intermediariosController as controller } from '../controllers/intermediarios.controller';
import {
  ciudadesSchema,
  comunasSchema,
  guardarIntermediarioSchema,
  guardarResponsableSchema,
  listarIntermediariosSchema,
  obtenerIntermediarioSchema,
  responsablesPorRegionSchema,
} from '../validations/intermediarios.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("INT_VER"), validate(listarIntermediariosSchema), asyncHandler(controller.listar));
router.get('/regiones', requirePermisos("INT_VER"), asyncHandler(controller.regiones));
router.get('/ciudades', requirePermisos("INT_VER"), validate(ciudadesSchema), asyncHandler(controller.ciudades));
router.get('/comunas', requirePermisos("INT_VER"), validate(comunasSchema), asyncHandler(controller.comunas));
router.get('/responsables', requirePermisos("INT_VER"), validate(responsablesPorRegionSchema), asyncHandler(controller.responsables));
router.post('/responsables', requirePermisos("INT_RESP"), validate(guardarResponsableSchema), asyncHandler(controller.crearResponsable));
router.post('/', requirePermisos("INT_CREAR"), validate(guardarIntermediarioSchema), asyncHandler(controller.crear));
router.put('/proempleo/:rut', requirePermisos("INT_EDIT"), validate(obtenerIntermediarioSchema), validate(guardarIntermediarioSchema), asyncHandler(controller.actualizar));
router.get('/:rut', requirePermisos("INT_VER"), validate(obtenerIntermediarioSchema), asyncHandler(controller.obtener));

export default router;
