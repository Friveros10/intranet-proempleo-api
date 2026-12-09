import { verificarRegion } from '../middlewares/alcanceRegional';
import { transferenciasService } from './transferencias.service';
import { Transaction } from "sequelize";
import { sequelize } from "../database/sequelize";
import { AppError } from "../utils/AppError";
import { revisionGastoRepository as repo } from "../repositories/revisionGasto.repository";
import {
  estadosObservacion,
  type AlcanceRevision, type DatosObservacion, type OrigenGasto,
} from "../validations/revisionGasto.validation";

async function obtenerGasto(id: number, origen: OrigenGasto, transaction?: Transaction) {
  const gasto = await repo.obtener(id, origen, transaction);
  if (!gasto) throw new AppError("Gasto no encontrado.", 404);
  return gasto;
}

export const revisionGastoService = {
  async obtener(id: number, origen: OrigenGasto, region?: number) {
    const gasto = await obtenerGasto(id, origen);
    verificarRegion(region, gasto.region);
    if (region !== undefined) await transferenciasService.buscarDecreto(gasto.decreto, region);
    const editable = !await repo.destinoAmbiguo([id], origen);
    return { gasto, estados: estadosObservacion, editable, observaciones: await repo.listar(id, origen, editable) };
  },

  guardar(id: number, origen: OrigenGasto, datos: DatosObservacion, alcance: AlcanceRevision, usuario: string) {
    return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (transaction) => {
      const gasto = await obtenerGasto(id, origen, transaction);
      if (alcance === "egreso" && (!gasto.egreso || /^0+$/.test(gasto.egreso))) {
        throw new AppError("El gasto no tiene un egreso para aplicar la observación.", 409);
      }
      const ids = await repo.destinos(gasto, origen, alcance, transaction);
      if (await repo.destinoAmbiguo(ids, origen, transaction)) {
        throw new AppError("Hay correlativos de gasto repetidos entre las tablas. No se puede identificar el destino de la observación.", 409);
      }
      for (const destino of ids) await repo.crear(destino, datos, usuario, transaction);
      return { total: ids.length, observaciones: await repo.listar(id, origen, true, transaction) };
    });
  },

  cambiar(id: number, origen: OrigenGasto, observacionId: number, datos: DatosObservacion | null) {
    return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (transaction) => {
      await obtenerGasto(id, origen, transaction);
      if (await repo.destinoAmbiguo([id], origen, transaction)) {
        throw new AppError("No se puede identificar el destino de la observación.", 409);
      }
      const modificada = datos
        ? await repo.actualizar(id, observacionId, datos, transaction)
        : await repo.eliminar(id, observacionId, transaction);
      if (!modificada) throw new AppError("Observación ProEmpleo no encontrada.", 404);
      return { observaciones: await repo.listar(id, origen, true, transaction) };
    });
  },
};
