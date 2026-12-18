import { consultarRendicionCierre } from "../repositories/rendicionCierre.repository";
import { verificarRegion } from '../middlewares/alcanceRegional';
import { transferenciasService } from './transferencias.service';
import { Transaction } from "sequelize";
import { sequelize } from "../database/sequelize";
import { detalleGastosRepository as repository } from "../repositories/detalleGastos.repository";
import { consultarGastosPorCentroCosto } from "../repositories/gastosCentroCosto.repository";
import { AppError } from "../utils/AppError";
import { bloquearGastosProyecto } from "../repositories/montosProyecto.sql";
import type {
  CrearDetalleGastoInput,
  EditarDetalleGastoInput,
  ListarDetalleGastosQuery,
} from "../validations/detalleGastos.validation";

async function buscarProyecto(
  decreto: string,
  folio: number,
  transaction?: Transaction,
  region?: number,
) {
  if (region !== undefined) await transferenciasService.buscarDecreto(decreto, region, transaction);
  const proyecto = await repository.buscarProyecto(decreto, folio, transaction);
  if (!proyecto)
    throw new AppError(
      "No se encontró el proyecto asociado a este decreto.",
      404,
    );
  if (!proyecto.region || proyecto.region < 0)
    throw new AppError("El proyecto no tiene una región registrada.", 409);
  verificarRegion(region, proyecto.region);
  const items = await repository.items(proyecto, transaction);
  return { proyecto, items };
}

async function verificarSaldoTransferido(
  ...args: Parameters<typeof repository.primerPeriodoSinSaldo>
) {
  const insuficiente = await repository.primerPeriodoSinSaldo(...args);
  if (insuficiente) {
    const mes = String(insuficiente.periodo % 100).padStart(2, "0");
    const anio = Math.floor(insuficiente.periodo / 100);
    const faltante = BigInt(insuficiente.faltante).toLocaleString("es-CL");
    throw new AppError(
      `El gasto supera el saldo de transferencias del proyecto en ${mes}/${anio}. Faltan $${faltante}.`,
      409,
    );
  }
}

async function verificarFechaTransferencia(decreto: string, folio: number, fecha: string, transaction: Transaction) {
  const primeraFecha = await repository.primeraFechaTransferencia(decreto, folio, transaction);
  if (!primeraFecha) {
    throw new AppError("El proyecto no tiene una transferencia registrada para este decreto.", 409);
  }
  if (fecha < primeraFecha) {
    throw new AppError(
      `La fecha del gasto no puede ser anterior a la primera transferencia (${primeraFecha.split("-").reverse().join("-")}).`,
      409,
    );
  }
}

async function cambiarGasto(id: number, data: EditarDetalleGastoInput | null, usuario: string) {
  const referencia = await repository.obtenerProempleo(id);
  if (!referencia) throw new AppError("Gasto ProEmpleo no encontrado.", 404);
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (transaction) => {
    if (!await bloquearGastosProyecto(referencia.folio, transaction)) {
      throw new AppError("El proyecto está siendo actualizado. Intenta nuevamente.", 409);
    }
    const gasto = await repository.obtenerProempleo(id, transaction);
    if (!gasto) throw new AppError("Gasto ProEmpleo no encontrado.", 404);
    const diferencia = BigInt(data?.monto ?? "0") - BigInt(gasto.monto);
    if (diferencia > 0n) {
      const item = (await repository.items(gasto, transaction)).find(({ id: itemId }) => itemId === gasto.item);
      if (!item || diferencia > BigInt(item.saldo)) {
        throw new AppError("El aumento supera el saldo disponible del ítem.", 409);
      }
    }
    if (data) {
      if (data.fecfac_detren && data.fecfac_detren !== gasto.fecfac_detren) {
        await verificarFechaTransferencia(gasto.decreto, gasto.folio, data.fecfac_detren, transaction);
      }
      const [anio, mes] = data.fecfac_detren?.split("-").map(Number) ?? [gasto.anio, gasto.mes];
      if (diferencia > 0n || anio * 100 + mes < gasto.anio * 100 + gasto.mes) {
        await verificarSaldoTransferido(gasto.folio, { anio, mes, monto: data.monto }, gasto, transaction);
      }
    }
    const resultado = await repository.cambiar(id, data, usuario, transaction);
    return { resultado, anterior: gasto };
  });
}

export const detalleGastosService = {
  cambiarGasto,
  async rendicionCierre(folio: string, anio: number, mes: number, region?: number) {
    const decreto = await transferenciasService.buscarDecreto(folio, region);
    const fecha = decreto.fec_dec;
    if (!fecha || anio * 100 + mes < Number(fecha.slice(0, 4)) * 100 + Number(fecha.slice(5, 7))) {
      throw new AppError("El período es anterior a la fecha del decreto.", 422);
    }
    return consultarRendicionCierre(decreto.fol_dec, fecha, anio, mes, region);
  },
  async resumenCentroCosto(folio: string, region?: number) {
    const { fol_dec, origen } = await transferenciasService.buscarDecreto(folio, region);
    const informe = await consultarGastosPorCentroCosto(fol_dec, origen, region);
    if (!informe.programas.length) {
      throw new AppError("El decreto no tiene un marco presupuestario asociado.", 422);
    }
    return { decreto: fol_dec, ...informe };
  },
  async resumenDecreto(folio: string, region?: number) {
    const { fol_dec, obs_dec, mon_dec, fec_dec, ano_dec } =
      await transferenciasService.buscarDecreto(folio, region);
    return {
      decreto: { fol_dec, obs_dec, mon_dec, fec_dec, ano_dec },
      rendiciones: await repository.resumenDecreto(fol_dec, region),
    };
  },
  async buscarProyecto(decreto: string, folio: number, region?: number) {
    const { proyecto, items } = await buscarProyecto(decreto, folio, undefined, region);
    const { marco, origen, ...datos } = proyecto;
    const primeraFechaTransferencia = await repository.primeraFechaTransferencia(decreto, folio);
    return { ...datos, primeraFechaTransferencia, items: items.map(({ id, nombre, saldo }) => ({ id, nombre, saldo })) };
  },

  async listar(query: ListarDetalleGastosQuery, region?: number) {
    if (region !== undefined) await transferenciasService.buscarDecreto(query.decreto, region);
    return repository.listar(query, region);
  },

  crear(data: CrearDetalleGastoInput, usuario: string, region?: number) {
    return sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        if (!await bloquearGastosProyecto(data.folio, transaction)) {
          throw new AppError("El proyecto está siendo actualizado. Intenta nuevamente.", 409);
        }
        const { proyecto, items } = await buscarProyecto(
          data.decreto,
          data.folio,
          transaction,
          region,
        );
        const item = items.find(({ id }) => id === data.item);
        if (!item || BigInt(data.monto) > BigInt(item.saldo)) {
          throw new AppError(
            "El gasto supera el saldo disponible del ítem o el ítem ya no tiene saldo.",
            409,
          );
        }
        await verificarFechaTransferencia(data.decreto, data.folio, data.fecfac_detren, transaction);
        await verificarSaldoTransferido(data.folio, data, null, transaction);
        const resultado = await repository.crear(data, proyecto, usuario, transaction);
        return { resultado, region: proyecto.region, nombreItem: item.nombre };
      },
    );
  },
};
