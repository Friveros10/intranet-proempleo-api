import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { oficioCoberturaController as controller } from '../controllers/oficioCobertura.controller';
import {
  ciudadesOficioSchema,
  comunasOficioSchema,
  crearOrdinarioSchema,
  folioOficioSchema,
  guardarCoberturasSchema,
  listarOrdinariosSchema,
  programasOficioSchema,
} from '../validations/oficioCobertura.validation';

const router = Router();
router.use(requireAuth);
router.get('/', requirePermisos("OFI_VER"), validate(listarOrdinariosSchema), asyncHandler(controller.listar));
router.get('/regiones', requirePermisos("OFI_VER"), asyncHandler(controller.regiones));
router.get('/ciudades', requirePermisos("OFI_VER"), validate(ciudadesOficioSchema), asyncHandler(controller.ciudades));
router.get('/comunas', requirePermisos("OFI_VER"), validate(comunasOficioSchema), asyncHandler(controller.comunas));
router.get('/programas/anios', requirePermisos("OFI_VER"), asyncHandler(controller.programasAnios));
router.get('/programas', requirePermisos("OFI_VER"), validate(programasOficioSchema), asyncHandler(controller.programas));
router.post('/ordinarios', requirePermisos("OFI_CREAR"), validate(crearOrdinarioSchema), asyncHandler(controller.crearOrdinario));
router.get('/ordinarios/:folio', requirePermisos("OFI_VER"), validate(folioOficioSchema), asyncHandler(controller.buscarOrdinario));
router.get('/ordinarios/:folio/coberturas', requirePermisos("OFI_VER"), validate(folioOficioSchema), asyncHandler(controller.coberturas));
router.post('/coberturas', requirePermisos("OFI_COB"), validate(guardarCoberturasSchema), asyncHandler(controller.guardarCoberturas));

export default router;
