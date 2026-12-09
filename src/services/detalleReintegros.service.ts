import { verificarRegion } from '../middlewares/alcanceRegional';
import { transferenciasService } from './transferencias.service';
import { Transaction } from 'sequelize';
import { sequelize } from '../database/sequelize';
import { detalleGastosRepository } from '../repositories/detalleGastos.repository';
import { detalleReintegrosRepository as repository } from '../repositories/detalleReintegros.repository';
import { AppError } from '../utils/AppError';
import type { CrearReintegroInput, EditarReintegroInput, ListarReintegrosQuery } from '../validations/detalleReintegros.validation';

async function buscarProyecto(decreto: string, folio: number, transaction?: Transaction, alcance?: number) {
  if (alcance !== undefined) await transferenciasService.buscarDecreto(decreto, alcance, transaction);
  const proyecto = await detalleGastosRepository.buscarProyecto(decreto, folio, transaction);
  if (!proyecto) throw new AppError('No se encontró el proyecto asociado a este decreto.', 404);
  if (!proyecto.region || proyecto.region < 0) throw new AppError('El proyecto no tiene una región registrada.', 409);
  verificarRegion(alcance, proyecto.region);
  const { folio: folioProyecto, nombre, region, nombreRegion, nombreEjecutor } = proyecto;
  return { folio: folioProyecto, nombre, region, nombreRegion, nombreEjecutor };
}

export const detalleReintegrosService = {
  buscarProyecto(decreto: string, folio: number, region?: number) {
    return buscarProyecto(decreto, folio, undefined, region);
  },
  async listar(query: ListarReintegrosQuery, region?: number) {
    if (region !== undefined) await transferenciasService.buscarDecreto(query.decreto, region);
    return repository.listar(query, region);
  },
  crear(data: CrearReintegroInput, usuario: string, region?: number) {
    return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (transaction) => {
      const proyecto = await buscarProyecto(data.decreto, data.folio, transaction, region);
      const resultado = await repository.crear(data, proyecto.region, usuario, transaction);
      return { resultado, region: proyecto.region };
    });
  },
  async cambiar(id: number, data: EditarReintegroInput | null, usuario: string) {
    const reintegro = await repository.cambiar(id, data, usuario);
    if (!reintegro) throw new AppError('Reintegro ProEmpleo no encontrado.', 404);
    return reintegro;
  },
};
