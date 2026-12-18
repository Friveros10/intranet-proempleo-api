import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../database/sequelize";

// El presupuesto distribuido proviene de PROITEMGAS. El gasto ejecutado
// se calcula directamente desde las rendiciones, por proyecto e ítem.
export const montosProyectoSql = `
  WITH movimientos AS (
    SELECT corr_itemGas item, CAST(mon_proitemgas AS DECIMAL(38,0)) monto, 'presupuesto' tipo
      FROM dbo.PROITEMGAS WHERE fol_pro = :folio AND :origen = 'legacy'
    UNION ALL
    SELECT corr_itemGas, CAST(mon_proitemgas AS DECIMAL(38,0)), 'presupuesto'
      FROM dbo.proitemgas_proempleo WHERE fol_pro = :folio
    UNION ALL
    SELECT corr_itemgas, CAST(mon_detren AS DECIMAL(38,0)), 'gasto'
      FROM dbo.DETRENDICION WHERE fol_pro = :folio AND ISNULL(est_detren, '') <> 'ELIMINADO'
        AND NULLIF(RTRIM(fol_dec), '') IS NOT NULL AND RTRIM(fol_dec) NOT IN ('0', '00000000')
    UNION ALL
    SELECT corr_itemgas, CAST(mon_detren AS DECIMAL(38,0)), 'gasto'
      FROM dbo.detrendicion_proempleo WHERE fol_pro = :folio AND ISNULL(est_detren, '') <> 'ELIMINADO'
        AND NULLIF(RTRIM(fol_dec), '') IS NOT NULL AND RTRIM(fol_dec) NOT IN ('0', '00000000')
  ), montos AS (
    SELECT item,
      SUM(CASE WHEN tipo = 'presupuesto' THEN monto ELSE 0 END) presupuesto,
      SUM(CASE WHEN tipo = 'gasto' THEN monto ELSE 0 END) gastado
    FROM movimientos WHERE item IS NOT NULL GROUP BY item
  )`;

type Partida = { folio: number; item: number; monto: string };

export async function guardarPresupuesto(partida: Partida, transaction: Transaction) {
  await sequelize.query(`
    UPDATE dbo.proitemgas_proempleo SET mon_proitemgas = :monto
    WHERE fol_pro = :folio AND corr_itemGas = :item;
    IF @@ROWCOUNT = 0
      INSERT INTO dbo.proitemgas_proempleo (corr_itemGas, fol_pro, mon_proitemgas, obs_proitemgas)
      VALUES (:item, :folio, :monto, NULL);
  `, { replacements: partida, transaction });
}
export async function bloquearGastosProyecto(folio: number, transaction: Transaction) {
  const [lock] = await sequelize.query<{ resultado: number }>(`
    DECLARE @resultado INT;
    EXEC @resultado = sys.sp_getapplock @Resource = :recurso, @LockMode = 'Exclusive',
      @LockOwner = 'Transaction', @LockTimeout = 5000;
    SELECT @resultado resultado;
  `, { replacements: { recurso: `gastos:proyecto:${folio}` }, type: QueryTypes.SELECT, transaction });
  return Boolean(lock && lock.resultado >= 0);
}
