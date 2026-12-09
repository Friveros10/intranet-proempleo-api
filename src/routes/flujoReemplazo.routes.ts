import { Router } from "express";
import { flujoReemplazoController as controller } from "../controllers/flujoReemplazo.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { requirePermisos } from "../middlewares/rbac.middleware";
import { validate } from "../middlewares/validate.middleware";
import { asyncHandler } from "../utils/asyncHandler";
import { configurarFlujoSchema, configurarPeriodoSchema, crearReemplazoIndividualSchema } from "../validations/flujoReemplazo.validation";
import { actualizarChecklistReemplazoSchema, actualizarEstadoReemplazoSchema, listarReemplazoSchema } from "../validations/reemplazoBenProyecto.validation";
import { actualizarEstadoDocReemplazoSchema } from "../validations/docReemplazoBenProyecto.validation";
import { errorCargaDocumentoReemplazo, uploadDocumentosReemplazoEnMemoria } from "../middlewares/upload.middleware";

export const configuracionFlujoRoutes = Router();
configuracionFlujoRoutes.use(requireAuth);
configuracionFlujoRoutes.get("/actual", requirePermisos("REM_CREAR", "REM_VERALL", "REM_VERREG"), asyncHandler(controller.actual));
configuracionFlujoRoutes.get("/", requirePermisos("CFG_FLUJO"), asyncHandler(controller.configuraciones));
configuracionFlujoRoutes.put("/:idRegion", requirePermisos("CFG_EDIT"), validate(configurarFlujoSchema), asyncHandler(controller.configurar));
configuracionFlujoRoutes.put("/:idRegion/periodo", requirePermisos("CFG_EDIT"), validate(configurarPeriodoSchema), asyncHandler(controller.configurarPeriodo));

const router = Router();
router.use(requireAuth);
router.get("/", requirePermisos("REM_VERALL", "REM_VERREG"), validate(listarReemplazoSchema), asyncHandler(controller.listar));
router.post("/", requirePermisos("REM_CREAR"), uploadDocumentosReemplazoEnMemoria.array("documentos"), validate(crearReemplazoIndividualSchema), asyncHandler(controller.crear));
router.patch("/checklist", requirePermisos("REM_CHECK"), requirePermisos("REM_APROB"), validate(actualizarChecklistReemplazoSchema), asyncHandler(controller.checklist));
router.get("/documentos/:id", requirePermisos("REM_VERALL", "REM_VERREG"), asyncHandler(controller.documentos));
router.patch("/documentos/:id/estado", requirePermisos("REM_DOCAPR", "REM_DOCREC"), validate(actualizarEstadoDocReemplazoSchema), asyncHandler(controller.estadoDocumento));
router.patch("/documentos/:id/archivo", requirePermisos("REM_DOC"), uploadDocumentosReemplazoEnMemoria.single("archivo"), asyncHandler(controller.reemplazarDocumento));
router.get("/:id", requirePermisos("REM_VERALL", "REM_VERREG"), asyncHandler(controller.obtener));
router.patch("/:id/estado", requirePermisos("REM_APROB", "REM_RECHAZ"), validate(actualizarEstadoReemplazoSchema), asyncHandler(controller.estado));
router.delete("/:id", requirePermisos("REM_ELIM"), asyncHandler(controller.eliminar));
router.use(errorCargaDocumentoReemplazo);

export default router;
