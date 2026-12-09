import { Router } from "express";
import { reemplazoBenProyectoController } from "../controllers/reemplazoBenProyecto.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { requirePermisos } from "../middlewares/rbac.middleware";
import { validate } from "../middlewares/validate.middleware";
import { errorCargaDocumentoReemplazo, uploadDocumentosReemplazoEnMemoria } from "../middlewares/upload.middleware";
import {
  crearReemplazoSchema,
  actualizarEstadoReemplazoSchema,
  actualizarChecklistReemplazoSchema,
  listarReemplazoSchema,
  listarComunasReemplazoSchema,
} from "../validations/reemplazoBenProyecto.validation";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(requireAuth);
router.get('/exportar', requirePermisos('REM_EXP'), validate(listarReemplazoSchema), asyncHandler(reemplazoBenProyectoController.exportar));

router.get(
  "/regiones",
  requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"),
  asyncHandler(reemplazoBenProyectoController.listarRegiones),
);
router.get(
  "/regiones-activas",
  requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"),
  asyncHandler(reemplazoBenProyectoController.listarRegionesActivas),
);
router.get(
  "/comunas",
  requirePermisos("REM_VERALL", "REM_VERREG", "REM_CREAR"),
  validate(listarComunasReemplazoSchema),
  asyncHandler(reemplazoBenProyectoController.listarComunas),
);
router.get(
  "/",
  requirePermisos("REM_VERALL", "REM_VERREG"),
  validate(listarReemplazoSchema),
  asyncHandler(reemplazoBenProyectoController.listar),
);
router.get(
  "/:id",
  requirePermisos("REM_VERALL", "REM_VERREG"),
  asyncHandler(reemplazoBenProyectoController.obtener),
);
router.post(
  "/",
  requirePermisos("REM_CREAR"),
  uploadDocumentosReemplazoEnMemoria.array("documentos"),
  validate(crearReemplazoSchema),
  asyncHandler(reemplazoBenProyectoController.crear),
);
router.patch(
  "/:id/estado",
  requirePermisos("REM_APROB", "REM_RECHAZ"),
  validate(actualizarEstadoReemplazoSchema),
  asyncHandler(reemplazoBenProyectoController.actualizarEstado),
);
router.patch(
  "/checklist",
  requirePermisos("REM_CHECK"),
  validate(actualizarChecklistReemplazoSchema),
  asyncHandler(reemplazoBenProyectoController.actualizarChecklist),
);
router.delete(
  "/:id",
  requirePermisos("REM_ELIM"),
  asyncHandler(reemplazoBenProyectoController.eliminar),
);

router.use(errorCargaDocumentoReemplazo);

export default router;
