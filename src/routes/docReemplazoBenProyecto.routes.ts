import { Router } from 'express';
import { docReemplazoBenProyectoController } from '../controllers/docReemplazoBenProyecto.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { requirePermisos } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import { errorCargaDocumentoReemplazo, uploadDocumentosReemplazoEnMemoria } from '../middlewares/upload.middleware';
import {
  crearDocReemplazoSchema,
  actualizarEstadoDocReemplazoSchema,
} from '../validations/docReemplazoBenProyecto.validation';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth);

router.get('/catalogo', requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"), asyncHandler(docReemplazoBenProyectoController.listarCatalogo));
router.get('/', requirePermisos("REM_VERALL"), asyncHandler(docReemplazoBenProyectoController.listar));
router.get('/reemplazo/:idReemplazo', requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"), asyncHandler(docReemplazoBenProyectoController.listarPorReemplazo));
router.get('/:id', requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"), asyncHandler(docReemplazoBenProyectoController.obtener));
router.post(
  '/',
  requirePermisos("REM_CREAR"),
  uploadDocumentosReemplazoEnMemoria.single('archivo'),
  validate(crearDocReemplazoSchema),
  asyncHandler(docReemplazoBenProyectoController.crear)
);
router.patch(
  '/:id/estado',
  requirePermisos("REM_DOCAPR", "REM_DOCREC"),
  validate(actualizarEstadoDocReemplazoSchema),
  asyncHandler(docReemplazoBenProyectoController.actualizarEstado)
);
router.patch(
  '/:id/archivo',
  requirePermisos("REM_DOC"),
  uploadDocumentosReemplazoEnMemoria.single('archivo'),
  asyncHandler(docReemplazoBenProyectoController.reemplazarArchivo)
);

router.use(errorCargaDocumentoReemplazo);

export default router;
