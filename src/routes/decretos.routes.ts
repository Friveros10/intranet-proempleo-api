import { Router } from 'express';
import { desvincularProyectoDecretoSchema } from '../validations/decretos.validation';
import { proyectosDecretoSchema, asociarProyectoDecretoSchema, buscarProyectoDecretoSchema } from '../validations/decretos.validation';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { decretosController as controller } from '../controllers/decretos.controller';
import { glosasDecretoSchema, guardarDecretoSchema, listarDecretosSchema, obtenerDecretoSchema } from '../validations/decretos.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("DEC_VER"), validate(listarDecretosSchema), asyncHandler(controller.listar));
router.get('/anios', requirePermisos("DEC_VER"), asyncHandler(controller.anios));
router.get('/estados', requirePermisos("DEC_VER"), asyncHandler(controller.estados));
router.get('/regiones', requirePermisos("DEC_VER"), asyncHandler(controller.regiones));
router.get('/programas', requirePermisos("DEC_VER"), asyncHandler(controller.programas));
router.get('/intermediarios', requirePermisos("DEC_VER"), asyncHandler(controller.intermediarios));
router.get('/programas/:id/glosas', requirePermisos("DEC_VER"), validate(glosasDecretoSchema), asyncHandler(controller.glosas));
router.post('/', requirePermisos("DEC_CREAR"), validate(guardarDecretoSchema), asyncHandler(controller.crear));
router.put('/proempleo/:folio', requirePermisos("DEC_EDIT"), validate(obtenerDecretoSchema), validate(guardarDecretoSchema), asyncHandler(controller.actualizar));
router.get('/:folio', requirePermisos("DEC_VER"), validate(obtenerDecretoSchema), asyncHandler(controller.obtener));
router.get('/:folio/proyectos', requirePermisos("DEC_VER", "DEC_VINC", "DEC_DESV"), validate(proyectosDecretoSchema), asyncHandler(controller.proyectos));
router.get('/:folio/proyectos/buscar', requirePermisos("DEC_VER", "DEC_VINC", "DEC_DESV"), validate(buscarProyectoDecretoSchema), asyncHandler(controller.buscarProyecto));
router.get('/:folio/proyectos/disponibles', requirePermisos("DEC_VER", "DEC_VINC", "DEC_DESV"), validate(proyectosDecretoSchema), asyncHandler(controller.proyectosDisponibles));
router.post('/:folio/proyectos', requirePermisos("DEC_VINC"), validate(proyectosDecretoSchema), validate(asociarProyectoDecretoSchema), asyncHandler(controller.asociarProyecto));
router.delete('/:folio/proyectos/:proyecto', requirePermisos("DEC_DESV"), validate(desvincularProyectoDecretoSchema), asyncHandler(controller.desvincularProyecto));

export default router;
