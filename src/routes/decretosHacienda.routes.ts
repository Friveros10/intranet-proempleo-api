import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { decretosHaciendaController as controller } from '../controllers/decretosHacienda.controller';
import { guardarDecretoHaciendaSchema, listarDecretosHaciendaSchema, obtenerDecretoHaciendaSchema } from '../validations/decretosHacienda.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("HAC_VER"), validate(listarDecretosHaciendaSchema), asyncHandler(controller.listar));
router.get('/anios', requirePermisos("HAC_VER"), asyncHandler(controller.anios));
router.get('/programas', requirePermisos("HAC_VER"), asyncHandler(controller.programas));
router.post('/', requirePermisos("HAC_CREAR"), validate(guardarDecretoHaciendaSchema), asyncHandler(controller.crear));
router.put('/proempleo/:folio', requirePermisos("HAC_EDIT"), validate(obtenerDecretoHaciendaSchema), validate(guardarDecretoHaciendaSchema), asyncHandler(controller.actualizar));
router.get('/:folio', requirePermisos("HAC_VER"), validate(obtenerDecretoHaciendaSchema), asyncHandler(controller.obtener));

export default router;
