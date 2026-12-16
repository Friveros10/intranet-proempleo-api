import { QueryTypes } from "sequelize";
import { sequelize } from "../database/sequelize";
import type { OrigenMarco, TipoResumenMarco } from "../validations/marco.validation";
import { transferenciasUnificadas } from "./transferencias.repository";

type TotalesMarco = {
  hacienda: string;
  decretos: string;
  proyectos: string;
  transferido: string;
  rendido: string;
};

export async function consultarResumenFinalMarco(id: number, origen: OrigenMarco, anio: number, tipo: TipoResumenMarco) {
  const [totales] = await sequelize.query<TotalesMarco>(`
    SET NOCOUNT ON;

    -- Materializar el alcance evita recalcular los mismos cruces para cada total.
    DECLARE @decretosMarco TABLE (fol_dec CHAR(8) COLLATE DATABASE_DEFAULT PRIMARY KEY, monto DECIMAL(38,0));
    DECLARE @vinculados TABLE (
      fol_dec CHAR(8) COLLATE DATABASE_DEFAULT NOT NULL,
      fol_pro INT NOT NULL,
      anioInicio INT,
      monto DECIMAL(38,0),
      PRIMARY KEY (fol_dec, fol_pro)
    );

    INSERT INTO @decretosMarco (fol_dec, monto)
    SELECT d.fol_dec, SUM(CAST(a.mon_decdet AS DECIMAL(38,0)))
    FROM dbo.DECDET a
    JOIN dbo.DECRETOS d ON d.fol_dec = a.fol_dec
    WHERE a.corr_mar = :id AND d.ano_dec = :anio AND (:incluirTodos = 1 OR d.programaInt = 'Intendencia_InvC')
      AND ISNULL(d.est_dec, '') <> 'ELIMINADO'
      AND NOT EXISTS (SELECT 1 FROM dbo.decretos_proempleo n WHERE n.fol_dec = d.fol_dec)
    GROUP BY d.fol_dec
    UNION ALL
    SELECT d.fol_dec, SUM(CAST(a.mon_decdet AS DECIMAL(38,0)))
    FROM dbo.decretosDetalle_proempleo a
    JOIN dbo.decretos_proempleo d ON d.fol_dec = a.fol_dec
    WHERE a.corr_mar = :id AND d.ano_dec = :anio AND (:incluirTodos = 1 OR d.programaInt = 'Intendencia_InvC')
      AND ISNULL(d.est_dec, '') <> 'ELIMINADO'
    GROUP BY d.fol_dec
    OPTION (RECOMPILE);

    IF EXISTS (SELECT 1 FROM @decretosMarco)
    BEGIN
      WITH asignaciones AS (
        SELECT a.fol_dec, a.fol_pro, a.mon_decpro
        FROM dbo.DECPRO a JOIN @decretosMarco d ON d.fol_dec = a.fol_dec
        WHERE ISNULL(a.est_decpro, '') <> 'ELIMINADO'
        UNION ALL
        SELECT a.fol_dec, a.fol_pro, a.mon_decpro
        FROM dbo.decpro_proempleo a JOIN @decretosMarco d ON d.fol_dec = a.fol_dec
        WHERE ISNULL(a.est_decpro, '') <> 'ELIMINADO'
      )
      INSERT INTO @vinculados (fol_dec, fol_pro, anioInicio, monto)
      SELECT a.fol_dec, a.fol_pro, YEAR(COALESCE(n.fecini_pro, p.fecini_pro)),
        SUM(CAST(a.mon_decpro AS DECIMAL(38,0)))
      FROM asignaciones a
      LEFT JOIN dbo.proyectos_proempleo n ON n.fol_pro = a.fol_pro
      LEFT JOIN dbo.PROYECTOS p ON p.fol_pro = a.fol_pro AND n.fol_pro IS NULL
      WHERE COALESCE(n.corr_mar, p.corr_mar) = :id
        AND ISNULL(COALESCE(n.est_pro, p.est_pro), '') <> 'ELIMINADO'
      GROUP BY a.fol_dec, a.fol_pro, YEAR(COALESCE(n.fecini_pro, p.fecini_pro))
      OPTION (RECOMPILE);
    END;

    DECLARE @transferido DECIMAL(38,0) = 0, @rendido DECIMAL(38,0) = 0;
    IF EXISTS (SELECT 1 FROM @vinculados)
    BEGIN
      WITH transferencias AS (${transferenciasUnificadas})
      SELECT @transferido = COALESCE(SUM(CAST(t.monto AS DECIMAL(38,0))), 0)
      FROM transferencias t
      JOIN @vinculados v ON v.fol_dec = t.fol_dec AND v.fol_pro = t.folio
      WHERE ISNULL(t.estado, '') <> 'ELIMINADO' AND YEAR(t.fec_trans) = :anio
      OPTION (RECOMPILE);

      WITH sumas AS (
        SELECT SUM(CAST(r.mon_detren AS DECIMAL(38,0))) monto FROM dbo.DETRENDICION r
        JOIN @vinculados v ON v.fol_dec = r.fol_dec AND v.fol_pro = r.fol_pro
        WHERE ISNULL(r.est_detren, '') <> 'ELIMINADO'
        UNION ALL
        SELECT SUM(CAST(r.mon_detren AS DECIMAL(38,0))) FROM dbo.detrendicion_proempleo r
        JOIN @vinculados v ON v.fol_dec = r.fol_dec AND v.fol_pro = r.fol_pro
        WHERE ISNULL(r.est_detren, '') <> 'ELIMINADO'
      )
      SELECT @rendido = COALESCE(SUM(monto), 0) FROM sumas OPTION (RECOMPILE);
    END;

    WITH hacienda AS (
      SELECT SUM(CAST(a.mon_dethac AS DECIMAL(38,0))) monto
      FROM dbo.DETDECHACIENDA a JOIN dbo.DECHACIENDA h ON h.fol_dechac = a.fol_dechac
      WHERE :origen = 'legacy' AND a.corr_mar = :id
        AND (:incluirTodos = 1 OR h.fol_dechac LIKE '%DH%') AND YEAR(h.fec_dechac) = :anio
        AND ISNULL(h.est_dechac, '') <> 'ELIMINADO'
        AND NOT EXISTS (SELECT 1 FROM dbo.dechacienda_proempleo n WHERE n.fol_dechac = h.fol_dechac)
      UNION ALL
      SELECT SUM(CAST(a.mon_dethac AS DECIMAL(38,0)))
      FROM dbo.detdechacienda_proempleo a JOIN dbo.dechacienda_proempleo h ON h.fol_dechac = a.fol_dechac
      WHERE a.corr_mar = :id AND a.origen_mar = :origen
        AND (:incluirTodos = 1 OR h.fol_dechac LIKE '%DH%') AND YEAR(h.fec_dechac) = :anio
        AND ISNULL(h.est_dechac, '') <> 'ELIMINADO'
    )
    SELECT
      CONVERT(VARCHAR(40), COALESCE((SELECT SUM(monto) FROM hacienda), 0)) hacienda,
      CONVERT(VARCHAR(40), COALESCE((SELECT SUM(monto) FROM @decretosMarco), 0)) decretos,
      CONVERT(VARCHAR(40), COALESCE((SELECT SUM(monto) FROM @vinculados WHERE anioInicio = :anio), 0)) proyectos,
      CONVERT(VARCHAR(40), @transferido) transferido,
      CONVERT(VARCHAR(40), @rendido) rendido
    OPTION (RECOMPILE);
  `, { type: QueryTypes.SELECT, replacements: { id, origen, anio, incluirTodos: Number(tipo === "total") } });
  return totales;
}
