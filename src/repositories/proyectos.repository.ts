import { QueryTypes, Transaction } from "sequelize";
import { sequelize } from "../database/sequelize";
import { AppError } from "../utils/AppError";
import { guardarPresupuesto, montosProyectoSql } from "./montosProyecto.sql";
import type { EstadoProyecto } from "../constants/EstadoProyecto";
import type { OrigenMarco } from "../validations/marco.validation";
import { horarioSemanalSchema } from "../validations/proyectos.validation";
import type {
  GastoProyectoInput,
  GuardarProyectoInput,
  HorarioSemanal,
  ListarProyectosQuery,
} from "../validations/proyectos.validation";

const LIMIT = 20;
const BENEFICIARIOS_LIMIT = 10;

function reservarCorrelativo(asignacion: "beneficiario" | "decreto") {
  const [legacy, tabla, columna] =
    asignacion === "beneficiario"
      ? ["BENPRO", "benpro_proempleo", "cor_benpro"]
      : ["DECPRO", "decpro_proempleo", "cor_decpro"];
  return `
    DECLARE @ultimoLegacy BIGINT, @ultimoProempleo BIGINT, @correlativo BIGINT;
    SELECT @ultimoLegacy = MAX(${columna}) FROM dbo.${legacy} WITH (TABLOCK, HOLDLOCK);
    SELECT @ultimoProempleo = MAX(${columna}) FROM dbo.${tabla} WITH (TABLOCKX, HOLDLOCK);
    SELECT @correlativo = MAX(valor) + 1 FROM (VALUES
      (CONVERT(BIGINT, 0)), (@ultimoLegacy), (@ultimoProempleo),
      (CONVERT(BIGINT, IDENT_CURRENT('dbo.${legacy}')))
    ) correlativos(valor);
  `;
}

function leerHorarioJson(json: string | null): HorarioSemanal | null {
  if (!json) return null;
  try {
    const horario = horarioSemanalSchema.safeParse(JSON.parse(json));
    return horario.success ? horario.data : null;
  } catch {
    return null;
  }
}

const columnas = `p.fol_pro, RTRIM(p.nom_pro) AS nom_pro, p.rutint_pro, p.ruteje_pro, p.reg_pro, p.ciu_pro, p.com_pro,
  p.obj_pro, p.imp_pro, p.obs_pro, p.mes_pro, p.emp_pro, p.fecini_pro, p.fecter_pro, p.rutres_pro,
  CAST(p.mon_pro AS VARCHAR(18)) AS mon_pro, RTRIM(p.jor_pro) AS jor_pro, p.ano_pro, RTRIM(p.est_pro) AS est_pro,
  p.usu_cre, p.fec_cre, p.usu_mod, p.fec_mod, p.usu_eli, p.fec_eli, p.corr_mar, p.usu_apr, p.key_imp`;

const union = `SELECT ${columnas}, NULL AS banco_pro, 'legacy' AS origen, N'Aprobado' AS estado_proyecto FROM dbo.PROYECTOS p
  UNION ALL SELECT ${columnas}, p.banco_pro, 'proempleo' AS origen, p.estado_proyecto FROM dbo.proyectos_proempleo p`;

const unionIntermediarios = `SELECT rut_int, RTRIM(dig_int) AS dig_int, nom_int, com_int, reg_int, Est_int, 'legacy' AS origen FROM dbo.INTERMEDIARIOS
  UNION ALL SELECT rut_int, RTRIM(dig_int) AS dig_int, nom_int, com_int, reg_int, Est_int, 'proempleo' AS origen FROM dbo.intermediarios_proempleo`;

const unionEjecutores = `SELECT rut_eje, RTRIM(dig_eje) AS dig_eje, nom_eje, com_eje, reg_eje, Est_eje, 'legacy' AS origen FROM dbo.EJECUTORES
  UNION ALL SELECT rut_eje, RTRIM(dig_eje) AS dig_eje, nom_eje, com_eje, reg_eje, Est_eje, 'proempleo' AS origen FROM dbo.ejecutores_proempleo`;

const unionResponsables = `SELECT rut_res, RTRIM(dig_res) AS dig_res, nom_res, pat_res, mat_res, car_res, tel_res,
    ema_res, com_res, reg_res, Est_res, 'legacy' AS origen FROM dbo.RESPONSABLES
  UNION ALL SELECT rut_res, RTRIM(dig_res) AS dig_res, nom_res, pat_res, mat_res, car_res, tel_res,
    ema_res, com_res, reg_res, Est_res, 'proempleo' AS origen FROM dbo.responsables_proempleo`;

const marcos = `SELECT ano_mar, est_mar FROM dbo.MARCO
  UNION ALL SELECT ano_mar, est_mar FROM dbo.marco_proempleo`;

export type ProyectoFila = {
  fol_pro: number;
  nom_pro: string;
  rutint_pro: number;
  ruteje_pro: number;
  reg_pro: number;
  ciu_pro: number;
  com_pro: number | null;
  obj_pro: string | null;
  imp_pro: string | null;
  obs_pro: string | null;
  mes_pro: number | null;
  emp_pro: number | null;
  fecini_pro: Date | null;
  fecter_pro: Date | null;
  rutres_pro: number | null;
  mon_pro: string | null;
  jor_pro: string | null;
  ano_pro: number | null;
  est_pro: string | null;
  estado_proyecto: EstadoProyecto;
  usu_apr: string | null;
  key_imp: string | null;
  usu_cre: string | null;
  fec_cre: Date | null;
  usu_mod: string | null;
  fec_mod: Date | null;
  usu_eli: string | null;
  fec_eli: Date | null;
  banco_pro: number | null;
  corr_mar: number | null;
  origen: OrigenMarco;
};

export type ProyectoListado = ProyectoFila & {
  nombreRegion: string | null;
  nombreCiudad: string | null;
  nombreComuna: string | null;
  nombreIntermediario: string | null;
  nombreEjecutor: string | null;
};

export type GastoProyecto = {
  corr_itemGas: number;
  nombre: string | null;
  mon_proitemgas: string;
  compaGas: string;
  obs_proitemgas: string | null;
};

export type ResponsableProyecto = {
  rut_res: number;
  dig_res: string;
  nom_res: string;
  pat_res: string;
  mat_res: string;
  car_res: string | null;
  tel_res: string | null;
  ema_res: string | null;
  origen: OrigenMarco;
};

export type ProyectoDetalle = ProyectoListado & {
  categoriaBanco: string | null;
  alcanceBanco: string | null;
  digIntermediario: string | null;
  digEjecutor: string | null;
  responsable: ResponsableProyecto | null;
  gastos: GastoProyecto[];
};

export type IntermediarioCatalogo = {
  rut_int: number;
  dig_int: string;
  nom_int: string;
  com_int: number | null;
};
export type EjecutorCatalogo = {
  rut_eje: number;
  dig_eje: string;
  nom_eje: string;
  com_eje: number | null;
};
export type ResponsableCatalogo = Omit<ResponsableProyecto, "origen"> & {
  com_res: number | null;
  origen: OrigenMarco;
};
export type PeriodoBeneficiarios = { anio: number; mes: number; total: number };

type Fila = ProyectoListado & {
  total: number;
  totalPages: number;
  pagina: number;
  fila: number | null;
};

export const proyectosRepository = {
  async decretosDisponibles(region: number, anio: number) {
    return sequelize.query<{
      fol_dec: string;
      folprov_dec: string | null;
      disponible: string;
    }>(
      `
      WITH decretos AS (
        SELECT fol_dec, folprov_dec, mon_dec, ano_dec, rutint_dec, est_dec FROM dbo.DECRETOS
        UNION ALL SELECT fol_dec, folprov_dec, mon_dec, ano_dec, rutint_dec, est_dec FROM dbo.decretos_proempleo
      ), intermediarios AS (
        SELECT rut_int, reg_int FROM dbo.INTERMEDIARIOS
        UNION ALL SELECT rut_int, reg_int FROM dbo.intermediarios_proempleo
      )
      SELECT DISTINCT RTRIM(d.fol_dec) fol_dec, RTRIM(d.folprov_dec) folprov_dec,
        CAST(COALESCE(d.mon_dec, 0) - COALESCE((SELECT SUM(a.mon_decpro) FROM (
          SELECT fol_dec, mon_decpro, est_decpro FROM dbo.DECPRO
          UNION ALL SELECT fol_dec, mon_decpro, est_decpro FROM dbo.decpro_proempleo
        ) a WHERE a.fol_dec = d.fol_dec AND (a.est_decpro IS NULL OR a.est_decpro <> 'ELIMINADO')), 0) AS VARCHAR(18)) disponible
      FROM decretos d WHERE d.ano_dec = :anio AND UPPER(d.fol_dec) NOT LIKE '%P%' AND (d.est_dec IS NULL OR d.est_dec <> 'ELIMINADO')
        AND EXISTS (SELECT 1 FROM intermediarios i WHERE i.rut_int = d.rutint_dec AND i.reg_int = :region)
      ORDER BY fol_dec`,
      { type: QueryTypes.SELECT, replacements: { region, anio } },
    );
  },

  async asignarDecreto(
    folio: number,
    decreto: string,
    monto: string,
    usuario: string,
    transaction: Transaction,
    folprov = "",
  ) {
    await sequelize.query(
      `
      ${reservarCorrelativo("decreto")}
      INSERT INTO dbo.decpro_proempleo (fol_dec, fol_pro, folprov_dec, cor_decpro, mon_decpro, usu_cre, fec_cre, est_decpro)
      VALUES (:decreto, :folio, :folprov, @correlativo, :monto, :usuario, GETDATE(), 'ACTIVO')`,
      {
        replacements: { folio, decreto, monto, usuario, folprov },
        transaction,
      },
    );
  },

  async decretoParaAsignar(decreto: string, transaction: Transaction) {
    const rows = await sequelize.query<{
      ano_dec: number;
      rutint_dec: number;
      folprov_dec: string | null;
      disponible: string;
    }>(
      `
      WITH decretos AS (
        SELECT fol_dec, folprov_dec, mon_dec, ano_dec, rutint_dec, est_dec FROM dbo.DECRETOS WITH (UPDLOCK, HOLDLOCK)
        UNION ALL SELECT fol_dec, folprov_dec, mon_dec, ano_dec, rutint_dec, est_dec FROM dbo.decretos_proempleo WITH (UPDLOCK, HOLDLOCK)
      )
      SELECT d.ano_dec, d.rutint_dec, RTRIM(d.folprov_dec) folprov_dec,
        CAST(COALESCE(d.mon_dec, 0) - COALESCE((SELECT SUM(a.mon_decpro) FROM (
          SELECT fol_dec, mon_decpro, est_decpro FROM dbo.DECPRO
          UNION ALL SELECT fol_dec, mon_decpro, est_decpro FROM dbo.decpro_proempleo
        ) a WHERE a.fol_dec = d.fol_dec AND (a.est_decpro IS NULL OR a.est_decpro <> 'ELIMINADO')), 0) AS VARCHAR(18)) disponible
      FROM decretos d WHERE d.fol_dec = :decreto AND (d.est_dec IS NULL OR d.est_dec <> 'ELIMINADO')`,
      {
        type: QueryTypes.SELECT,
        replacements: { decreto },
        transaction,
      },
    );
    return rows[0];
  },

  async intermediarioEnRegion(
    rut: number,
    region: number,
    transaction?: Transaction,
  ) {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) total FROM (
        SELECT rut_int, reg_int FROM dbo.INTERMEDIARIOS
        UNION ALL SELECT rut_int, reg_int FROM dbo.intermediarios_proempleo
      ) i WHERE i.rut_int = :rut AND i.reg_int = :region`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut, region },
        transaction,
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async opcionesFiltros(anio?: number) {
    const base = `WITH proyectos AS (${union}), disponibles AS (
      SELECT * FROM proyectos WHERE (est_pro IS NULL OR est_pro <> 'ELIMINADO')
    )`;
    const options = { type: QueryTypes.SELECT as const };
    const [regiones, intermediarios, ejecutores] = await Promise.all([
      sequelize.query<{ cod_region: number; nom_region: string }>(
        `${anio === undefined ? "" : base}
        SELECT r.cod_region, RTRIM(r.Nom_region) AS nom_region FROM dbo.REGIONES r
        ${anio === undefined ? "" : "WHERE EXISTS (SELECT 1 FROM disponibles p WHERE p.reg_pro = r.cod_region AND p.ano_pro = :anio)"}
        ORDER BY r.cod_region`,
        { ...options, replacements: anio === undefined ? {} : { anio } },
      ),
      sequelize.query<IntermediarioCatalogo>(
        `${base}
        SELECT i.rut_int, MAX(i.dig_int) AS dig_int, MAX(RTRIM(i.nom_int)) AS nom_int, MAX(i.com_int) AS com_int
        FROM (${unionIntermediarios}) i
        WHERE EXISTS (SELECT 1 FROM disponibles p WHERE p.rutint_pro = i.rut_int AND p.ano_pro IN (2025, 2026))
        GROUP BY i.rut_int ORDER BY nom_int`,
        options,
      ),
      sequelize.query<EjecutorCatalogo>(
        `${base}
        SELECT e.rut_eje, MAX(e.dig_eje) AS dig_eje, MAX(RTRIM(e.nom_eje)) AS nom_eje, MAX(e.com_eje) AS com_eje
        FROM (${unionEjecutores}) e
        WHERE EXISTS (SELECT 1 FROM disponibles p WHERE p.ruteje_pro = e.rut_eje AND p.ano_pro IN (2025, 2026))
        GROUP BY e.rut_eje ORDER BY nom_eje`,
        options,
      ),
    ]);
    return { regiones, intermediarios, ejecutores };
  },

  async listar({
    folio,
    banco,
    anio,
    intermediario,
    ejecutor,
    region,
    comuna,
    page,
  }: ListarProyectosQuery) {
    const filtros = [
      "(est_pro IS NULL OR est_pro <> 'ELIMINADO')",
      ...(folio === undefined ? [] : ["fol_pro = :folio"]),
      ...(banco === undefined ? [] : ["banco_pro = :banco"]),
      ...(anio === undefined ? [] : ["ano_pro = :anio"]),
      ...(intermediario === undefined ? [] : ["rutint_pro = :intermediario"]),
      ...(ejecutor === undefined ? [] : ["ruteje_pro = :ejecutor"]),
      ...(region === undefined ? [] : ["reg_pro = :region"]),
      ...(comuna === undefined ? [] : ["com_pro = :comuna"]),
    ];
    const rows = await sequelize.query<Fila>(
      `
      WITH unificados AS (${union}),
      filtrados AS (SELECT * FROM unificados ${filtros.length ? `WHERE ${filtros.join(" AND ")}` : ""}),
      numerados AS (SELECT *, ROW_NUMBER() OVER (ORDER BY fec_cre DESC, fol_pro DESC, origen ASC) fila FROM filtrados),
      totales AS (SELECT COUNT(*) total FROM filtrados),
      paginas AS (SELECT total, CASE WHEN total = 0 THEN 1 ELSE (total - 1) / :limite + 1 END totalPages FROM totales),
      meta AS (SELECT *, CASE WHEN :pagina > totalPages THEN totalPages ELSE :pagina END pagina FROM paginas)
      SELECT n.*, m.total, m.totalPages, m.pagina,
        r.Nom_region AS nombreRegion, ci.nom_ciu AS nombreCiudad, co.nom_com AS nombreComuna,
        i.nom_int AS nombreIntermediario, e.nom_eje AS nombreEjecutor
      FROM meta m LEFT JOIN numerados n
        ON n.fila BETWEEN ((m.pagina - 1) * :limite + 1) AND (m.pagina * :limite)
      LEFT JOIN dbo.REGIONES r ON r.cod_region = n.reg_pro
      LEFT JOIN dbo.CIUDADES ci ON ci.cod_ciu = n.ciu_pro
      LEFT JOIN dbo.COMUNAS co ON co.cod_com = n.com_pro
      LEFT JOIN (${unionIntermediarios}) i ON i.rut_int = n.rutint_pro
      LEFT JOIN (${unionEjecutores}) e ON e.rut_eje = n.ruteje_pro
      ORDER BY n.fila`,
      {
        type: QueryTypes.SELECT,
        replacements: {
          folio,
          banco,
          anio,
          intermediario,
          ejecutor,
          region,
          comuna,
          pagina: page,
          limite: LIMIT,
        },
      },
    );
    const meta = rows[0];
    const data = rows
      .filter((row) => row.fila !== null)
      .map(({ total, totalPages, pagina, fila, ...proyecto }) => proyecto);
    return {
      data,
      pagination: {
        page: meta.pagina,
        limit: LIMIT,
        total: meta.total,
        totalPages: meta.totalPages,
      },
    };
  },

  async obtener(
    folio: number,
    origen: OrigenMarco = "legacy",
    transaction?: Transaction,
  ): Promise<ProyectoDetalle | null> {
    const esProempleo = origen === "proempleo";
    const tabla = esProempleo ? "proyectos_proempleo" : "PROYECTOS";
    const rows = await sequelize.query<
      ProyectoListado & {
        banco_sel: number | null;
        coberturaAdmin: boolean;
        categoriaBanco: string | null;
        alcanceBanco: string | null;
        dig_int: string | null;
        dig_eje: string | null;
        res_rut: number | null;
        res_dig: string | null;
        res_nom: string | null;
        res_pat: string | null;
        res_mat: string | null;
        res_car: string | null;
        res_tel: string | null;
        res_ema: string | null;
        res_origen: OrigenMarco | null;
      }
    >(
      `
      WITH intermediarios AS (${unionIntermediarios}),
      ejecutores AS (${unionEjecutores}),
      responsables AS (${unionResponsables})
      SELECT ${columnas}, ${esProempleo ? "p.banco_pro" : "NULL"} AS banco_sel, :origen AS origen,
        ${esProempleo ? "p.coberturaAdmin" : "CAST(0 AS BIT)"} AS coberturaAdmin,
        ${esProempleo ? "b.categoria" : "NULL"} AS categoriaBanco,
        ${esProempleo ? "b.alcance" : "NULL"} AS alcanceBanco,
        ${esProempleo ? "p.estado_proyecto" : "N'Aprobado'"} AS estado_proyecto,
        r.Nom_region AS nombreRegion, ci.nom_ciu AS nombreCiudad, co.nom_com AS nombreComuna,
        i.nom_int AS nombreIntermediario, i.dig_int, e.nom_eje AS nombreEjecutor, e.dig_eje,
        res.rut_res AS res_rut, res.dig_res AS res_dig, res.nom_res AS res_nom, res.pat_res AS res_pat,
        res.mat_res AS res_mat, res.car_res AS res_car, res.tel_res AS res_tel, res.ema_res AS res_ema,
        res.origen AS res_origen
      FROM dbo.[${tabla}] p ${transaction ? "WITH (UPDLOCK, HOLDLOCK)" : ""}
      ${esProempleo ? "LEFT JOIN dbo.banco_proyectos_proempleo b ON b.id = p.banco_pro" : ""}
      LEFT JOIN dbo.REGIONES r ON r.cod_region = p.reg_pro
      LEFT JOIN dbo.CIUDADES ci ON ci.cod_ciu = p.ciu_pro
      LEFT JOIN dbo.COMUNAS co ON co.cod_com = p.com_pro
      LEFT JOIN intermediarios i ON i.rut_int = p.rutint_pro
      LEFT JOIN ejecutores e ON e.rut_eje = p.ruteje_pro
      LEFT JOIN responsables res ON res.rut_res = p.rutres_pro
      WHERE p.fol_pro = :folio`,
      {
        type: QueryTypes.SELECT,
        replacements: { folio, origen },
        transaction,
      },
    );
    const row = rows[0];
    if (!row) return null;
    const {
      banco_sel,
      dig_int,
      dig_eje,
      res_rut,
      res_dig,
      res_nom,
      res_pat,
      res_mat,
      res_car,
      res_tel,
      res_ema,
      res_origen,
      ...proyecto
    } = row;
    const gastos = await this.gastos(folio, origen, transaction);
    return {
      ...proyecto,
      banco_pro: banco_sel,
      digIntermediario: dig_int,
      digEjecutor: dig_eje,
      responsable:
        res_rut === null
          ? null
          : {
              rut_res: res_rut,
              dig_res: res_dig ?? "",
              nom_res: res_nom ?? "",
              pat_res: res_pat ?? "",
              mat_res: res_mat ?? "",
              car_res: res_car,
              tel_res: res_tel,
              ema_res: res_ema,
              origen: res_origen ?? "legacy",
            },
      gastos,
    };
  },

  async gastos(
    folio: number,
    origen: OrigenMarco,
    transaction?: Transaction,
  ): Promise<GastoProyecto[]> {
    return sequelize.query<GastoProyecto>(
      `
      ${montosProyectoSql}, items AS (
        SELECT item FROM montos
        UNION SELECT i.corr_itemGas FROM dbo.itemgastos_unificados i
        INNER JOIN dbo.PROYECTOS p ON p.corr_mar = i.corr_mar
        WHERE :origen = 'legacy' AND p.fol_pro = :folio
      )
      SELECT t.item corr_itemGas, RTRIM(i.nom_itemGas) nombre,
        CONVERT(VARCHAR(40), ISNULL(m.presupuesto, 0)) mon_proitemgas,
        CONVERT(VARCHAR(40), ISNULL(m.gastado, 0)) compaGas, NULL obs_proitemgas
      FROM items t LEFT JOIN montos m ON m.item = t.item
      LEFT JOIN dbo.itemgastos_unificados i ON i.corr_itemGas = t.item
      ORDER BY t.item
    `,
      { replacements: { folio, origen }, type: QueryTypes.SELECT, transaction },
    );
  },

  periodosBeneficiarios(folio: number): Promise<PeriodoBeneficiarios[]> {
    return sequelize.query<PeriodoBeneficiarios>(
      `
      WITH asignaciones AS (
        SELECT ano_BenPro AS anio, mes_benpro AS mes, fol_pro, rut_ben, est_benpro FROM dbo.BENPRO
        UNION ALL
        SELECT ano_BenPro, mes_benpro, fol_pro, rut_ben, est_benpro FROM dbo.benpro_proempleo
      )
      SELECT anio, mes, COUNT(DISTINCT rut_ben) AS total
      FROM asignaciones
      WHERE fol_pro = :folio AND (est_benpro IS NULL OR RTRIM(est_benpro) <> 'ELIMINADO')
      GROUP BY anio, mes ORDER BY anio DESC, mes DESC`,
      {
        type: QueryTypes.SELECT,
        replacements: { folio },
      },
    );
  },

  async beneficiarios(
    folio: number,
    anio: number,
    mes: number,
    page: number | null,
    rut?: string,
    transaction?: Transaction,
  ) {
    type FilaBeneficiario = {
      rut_ben: number | null;
      dig_ben: string | null;
      nom_ben: string | null;
      pat_ben: string | null;
      mat_ben: string | null;
      nombreComuna: string | null;
      est_benpro: string | null;
      dir_benpro: string | null;
      funcion_benpro?: string | null;
      lugar_benpro?: string | null;
      horario_benpro: string | null;
      horario_benproJson: string | null;
      asignacionOrigen: OrigenMarco | null;
      fila: number | null;
      total: number;
      totalPages: number;
      pagina: number;
    };
    const rows = await sequelize.query<FilaBeneficiario>(
      `
      WITH asignacionesBase AS (
        SELECT fol_pro, ano_BenPro AS anio, mes_benpro AS mes, rut_ben, est_benpro, dir_benpro, com_ben,
          CAST(NULL AS VARCHAR(255)) AS horario_benpro, CAST(NULL AS NVARCHAR(MAX)) AS horario_benproJson,
          CAST(NULL AS NVARCHAR(250)) AS funcion_benpro, CAST(NULL AS NVARCHAR(250)) AS lugar_benpro,
          'legacy' AS asignacionOrigen FROM dbo.BENPRO
        UNION ALL
        SELECT fol_pro, ano_BenPro, mes_benpro, rut_ben, est_benpro, dir_benpro, com_ben, horario_benpro,
          horario_benproJson, funcion_benpro, lugar_benpro, 'proempleo' FROM dbo.benpro_proempleo
      ), asignaciones AS (
        SELECT *, ROW_NUMBER() OVER (
          PARTITION BY fol_pro, anio, mes, rut_ben
          ORDER BY CASE asignacionOrigen WHEN 'proempleo' THEN 0 ELSE 1 END
        ) AS prioridadAsignacion FROM asignacionesBase
      ), beneficiarios AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY rut_ben ORDER BY CASE origen WHEN 'proempleo' THEN 0 ELSE 1 END) prioridad
        FROM dbo.beneficiarios_consulta WHERE est_ben IS NULL OR RTRIM(est_ben) <> 'ELIMINADO'
      ), filtrados AS (
        SELECT a.rut_ben, b.dig_ben, b.nom_ben, b.pat_ben, b.mat_ben, c.nom_com AS nombreComuna,
          a.dir_benpro, a.horario_benpro, a.horario_benproJson, a.funcion_benpro, a.lugar_benpro, a.est_benpro, a.asignacionOrigen
        FROM asignaciones a LEFT JOIN beneficiarios b ON b.rut_ben = a.rut_ben AND b.prioridad = 1
        LEFT JOIN dbo.COMUNAS c ON c.cod_com = a.com_ben
        WHERE a.fol_pro = :folio AND a.anio = :anio AND a.mes = :mes
          AND CONCAT(CAST(a.rut_ben AS VARCHAR(10)), '-', COALESCE(b.dig_ben, '')) LIKE :rut
          AND a.prioridadAsignacion = 1
          AND (a.est_benpro IS NULL OR RTRIM(a.est_benpro) <> 'ELIMINADO')
      ), numerados AS (
        SELECT *, ROW_NUMBER() OVER (ORDER BY pat_ben, mat_ben, nom_ben, rut_ben) fila FROM filtrados
      ), totales AS (SELECT COUNT(*) total FROM filtrados),
      meta AS (SELECT total, CASE WHEN total = 0 THEN 1 ELSE (total - 1) / :limite + 1 END totalPages FROM totales),
      pagina AS (SELECT *, CASE WHEN :pagina > totalPages THEN totalPages ELSE :pagina END pagina FROM meta)
      SELECT n.*, p.total, p.totalPages, p.pagina FROM pagina p LEFT JOIN numerados n
        ON n.fila BETWEEN ((p.pagina - 1) * :limite + 1) AND (p.pagina * :limite)
      ORDER BY n.fila`,
      {
        type: QueryTypes.SELECT,
        replacements: {
          folio,
          anio,
          mes,
          pagina: page ?? 1,
          limite: page === null ? 2147483647 : BENEFICIARIOS_LIMIT,
          rut: `%${(rut ?? "").replace(/[.\s]/g, "").toUpperCase()}%`,
        },
        transaction,
      },
    );
    const meta = rows[0];
    const data = rows
      .filter((row) => row.fila !== null)
      .map(({ fila, total, totalPages, pagina, ...row }) => ({
        ...row,
        horario_benproJson: leerHorarioJson(row.horario_benproJson),
      }));
    return {
      data,
      pagination: {
        page: meta.pagina,
        limit: BENEFICIARIOS_LIMIT,
        total: meta.total,
        totalPages: meta.totalPages,
      },
    };
  },

  decretos(folio: number, transaction?: Transaction) {
    return sequelize.query<{
      fol_dec: string;
      folprov_dec: string;
      cor_decpro: number;
      mon_decpro: string;
      origen: OrigenMarco;
    }>(
      `
      SELECT RTRIM(fol_dec) fol_dec, RTRIM(folprov_dec) folprov_dec, cor_decpro,
        CAST(mon_decpro AS VARCHAR(18)) mon_decpro, origen
      FROM (
        SELECT fol_dec, folprov_dec, cor_decpro, mon_decpro, fol_pro, est_decpro, 'legacy' AS origen FROM dbo.DECPRO
        UNION ALL
        SELECT fol_dec, folprov_dec, cor_decpro, mon_decpro, fol_pro, est_decpro, 'proempleo' FROM dbo.decpro_proempleo
      ) d WHERE fol_pro = :folio AND (est_decpro IS NULL OR RTRIM(est_decpro) <> 'ELIMINADO')
      ORDER BY fol_dec DESC, cor_decpro DESC`,
      { type: QueryTypes.SELECT, replacements: { folio }, transaction },
    );
  },

  async marcosDecretosGastos(folio: number, transaction?: Transaction) {
    return sequelize.query<{ corr_mar: number | null }>(
      `
      WITH asociaciones AS (
        SELECT fol_dec, est_decpro FROM dbo.DECPRO WHERE fol_pro = :folio
        UNION ALL SELECT fol_dec, est_decpro FROM dbo.decpro_proempleo WHERE fol_pro = :folio
      ), decretos AS (
        SELECT fol_dec, est_dec FROM dbo.DECRETOS
        UNION ALL SELECT fol_dec, est_dec FROM dbo.decretos_proempleo
      ), detalles AS (
        SELECT fol_dec, corr_mar FROM dbo.DECDET
        UNION ALL SELECT fol_dec, corr_mar FROM dbo.decretosDetalle_proempleo
      )
      SELECT DISTINCT d.corr_mar FROM asociaciones a
      INNER JOIN decretos h ON h.fol_dec = a.fol_dec AND ISNULL(h.est_dec, '') <> 'ELIMINADO'
      LEFT JOIN detalles d ON d.fol_dec = a.fol_dec AND d.corr_mar > 0
      WHERE ISNULL(a.est_decpro, '') <> 'ELIMINADO'
    `,
      { replacements: { folio }, type: QueryTypes.SELECT, transaction },
    );
  },

  async montoDecretosActivos(folio: number, transaction?: Transaction) {
    const [fila] = await sequelize.query<{ monto: string | null }>(
      `
      WITH asociaciones AS (
        SELECT fol_dec, mon_decpro, est_decpro FROM dbo.DECPRO WHERE fol_pro = :folio
        UNION ALL SELECT fol_dec, mon_decpro, est_decpro FROM dbo.decpro_proempleo WHERE fol_pro = :folio
      ), decretos AS (
        SELECT fol_dec, est_dec FROM dbo.DECRETOS
        UNION ALL SELECT fol_dec, est_dec FROM dbo.decretos_proempleo
      )
      SELECT CONVERT(VARCHAR(40), SUM(CAST(ISNULL(a.mon_decpro, 0) AS DECIMAL(38,0)))) monto
      FROM asociaciones a
      WHERE ISNULL(a.est_decpro, '') <> 'ELIMINADO'
        AND EXISTS (SELECT 1 FROM decretos d WHERE d.fol_dec = a.fol_dec AND ISNULL(d.est_dec, '') <> 'ELIMINADO')
    `,
      { replacements: { folio }, type: QueryTypes.SELECT, transaction },
    );
    return fila?.monto ?? null;
  },

  async sincronizarMontoDecretos(folio: number, transaction: Transaction) {
    const monto = (await this.montoDecretosActivos(folio, transaction)) ?? "0";
    if (BigInt(monto) > 999999999999999999n) {
      throw new AppError(
        "El total asignado al proyecto supera el máximo de 18 dígitos.",
        409,
      );
    }
    await sequelize.query(
      `
      UPDATE dbo.proyectos_proempleo SET mon_pro = :monto WHERE fol_pro = :folio
    `,
      { replacements: { folio, monto }, transaction },
    );
    return monto;
  },

  async vincularMarcoGastos(
    folio: number,
    marco: number,
    transaction: Transaction,
  ) {
    await sequelize.query(
      `
      UPDATE p SET corr_mar = m.corr_mar, subtitulo_mar = ISNULL(m.subtitulo_mar, 0),
        item_mar = ISNULL(m.item_mar, 0), linea_mar = ISNULL(m.linea_mar, 0)
      FROM dbo.proyectos_proempleo p
      INNER JOIN (
        SELECT corr_mar, subtitulo_mar, item_mar, linea_mar FROM dbo.MARCO
        UNION ALL SELECT corr_mar, subtitulo_mar, item_mar, linea_mar FROM dbo.marco_proempleo
      ) m ON m.corr_mar = :marco
      WHERE p.fol_pro = :folio AND ISNULL(p.corr_mar, 0) <= 0
    `,
      { replacements: { folio, marco }, transaction },
    );
  },

  async existeBeneficiario(
    rut: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) total FROM dbo.beneficiarios_consulta
      WHERE rut_ben = :rut AND (est_ben IS NULL OR RTRIM(est_ben) <> 'ELIMINADO')`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut },
        transaction,
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async buscarBeneficiario(rut: number) {
    const rows = await sequelize.query<{
      rut_ben: number;
      dig_ben: string | null;
      nom_ben: string | null;
      pat_ben: string | null;
      mat_ben: string | null;
      dir_ben: string | null;
      nombreComuna: string | null;
    }>(
      `
      WITH beneficiarios AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY rut_ben ORDER BY CASE origen WHEN 'proempleo' THEN 0 ELSE 1 END) prioridad
        FROM dbo.beneficiarios_consulta
        WHERE rut_ben=:rut AND (est_ben IS NULL OR RTRIM(est_ben) <> 'ELIMINADO')
      )
      SELECT b.rut_ben, b.dig_ben, b.nom_ben, b.pat_ben, b.mat_ben, b.dir_ben,
        c.nom_com AS nombreComuna
      FROM beneficiarios b LEFT JOIN dbo.COMUNAS c ON c.cod_com=b.com_ben WHERE b.prioridad=1`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut },
      },
    );
    return rows[0] ?? null;
  },

  async beneficiarioAsignado(
    rut: number,
    anio: number,
    mes: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) total FROM (
        SELECT rut_ben, est_benpro FROM dbo.BENPRO WHERE ano_BenPro=:anio AND mes_benpro=:mes
        UNION ALL
        SELECT rut_ben, est_benpro FROM dbo.benpro_proempleo WHERE ano_BenPro=:anio AND mes_benpro=:mes
      ) b WHERE rut_ben=:rut AND (est_benpro IS NULL OR RTRIM(est_benpro) <> 'ELIMINADO')`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut, anio, mes },
        transaction,
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async agregarBeneficiario(
    folio: number,
    rut: number,
    data: {
      anio: number;
      mes: number;
      dir_benpro: string | null;
      funcion_benpro?: string | null;
      lugar_benpro?: string | null;
      horario_benpro: string | null;
      horario_benproJson: HorarioSemanal | null;
      com_ben: number | null;
    },
    usuario: string,
    transaction: Transaction,
  ) {
    await sequelize.query(
      `
      ${reservarCorrelativo("beneficiario")}
      INSERT INTO dbo.benpro_proempleo
        (ano_BenPro, mes_benpro, fol_pro, rut_ben, com_ben, cor_benpro, est_benpro, usu_cre, fec_cre, dir_benpro, horario_benpro, horario_benproJson, funcion_benpro, lugar_benpro)
      SELECT :anio, :mes, :folio, :rut, :comuna,
        @correlativo, 'ACTIVO', :usuario, GETDATE(), :direccion, :horario, :horarioJson, :funcion, :lugar
      FROM dbo.beneficiarios_consulta b WHERE b.rut_ben=:rut
      ORDER BY CASE b.origen WHEN 'proempleo' THEN 0 ELSE 1 END OFFSET 0 ROWS FETCH NEXT 1 ROW ONLY`,
      {
        type: QueryTypes.INSERT,
        replacements: {
          folio,
          rut,
          anio: data.anio,
          mes: data.mes,
          direccion: data.dir_benpro,
          funcion: data.funcion_benpro ?? null,
          lugar: data.lugar_benpro ?? null,
          horario: data.horario_benpro,
          horarioJson: data.horario_benproJson
            ? JSON.stringify(data.horario_benproJson)
            : null,
          comuna: data.com_ben,
          usuario,
        },
        transaction,
      },
    );
  },

  async actualizarHorarioBeneficiario(
    folio: number,
    rut: number,
    periodo: { anio: number; mes: number },
    data: {
      dir_benpro?: string;
      funcion_benpro?: string;
      lugar_benpro?: string;
      horario_benpro?: string;
      horario_benproJson?: HorarioSemanal;
    },
    usuario: string,
    transaction: Transaction,
  ) {
    return sequelize.query<{
      id: number;
      direccionAnterior: string | null;
      direccion: string | null;
      funcionAnterior: string | null;
      funcion: string | null;
      lugarAnterior: string | null;
      lugar: string | null;
      horarioAnterior: string | null;
      horario: string | null;
    }>(
      `
      UPDATE dbo.benpro_proempleo SET dir_benpro = COALESCE(:direccion, dir_benpro),
        funcion_benpro = COALESCE(:funcion, funcion_benpro),
        lugar_benpro = COALESCE(:lugar, lugar_benpro),
        horario_benpro = COALESCE(:horario, horario_benpro),
        horario_benproJson = COALESCE(:horarioJson, horario_benproJson),
        usu_mod = :usuario, fec_mod = GETDATE()
      OUTPUT INSERTED.id, DELETED.dir_benpro AS direccionAnterior, INSERTED.dir_benpro AS direccion,
        DELETED.funcion_benpro AS funcionAnterior, INSERTED.funcion_benpro AS funcion,
        DELETED.lugar_benpro AS lugarAnterior, INSERTED.lugar_benpro AS lugar,
        DELETED.horario_benpro AS horarioAnterior, INSERTED.horario_benpro AS horario
      WHERE fol_pro = :folio AND rut_ben = :rut AND ano_BenPro = :anio AND mes_benpro = :mes
        AND (est_benpro IS NULL OR RTRIM(est_benpro) <> 'ELIMINADO')`,
      {
        type: QueryTypes.SELECT,
        replacements: {
          folio,
          rut,
          ...periodo,
          usuario,
          direccion: data.dir_benpro ?? null,
          funcion: data.funcion_benpro ?? null,
          lugar: data.lugar_benpro ?? null,
          horario: data.horario_benpro ?? null,
          horarioJson: data.horario_benproJson
            ? JSON.stringify(data.horario_benproJson)
            : null,
        },
        transaction,
      },
    );
  },

  async eliminarBeneficiario(
    folio: number,
    rut: number,
    anio: number,
    mes: number,
    usuario: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ id: number }>(
      `
      UPDATE dbo.benpro_proempleo SET est_benpro='ELIMINADO', usu_eli=:usuario, fec_eli=GETDATE()
      OUTPUT INSERTED.id WHERE fol_pro=:folio AND rut_ben=:rut AND ano_BenPro=:anio AND mes_benpro=:mes
        AND (est_benpro IS NULL OR RTRIM(est_benpro) <> 'ELIMINADO')`,
      {
        type: QueryTypes.SELECT,
        replacements: { folio, rut, anio, mes, usuario },
        transaction,
      },
    );
    return rows.length > 0;
  },

  async proximoFolio(): Promise<number> {
    const rows = await sequelize.query<{ maximo: number | null }>(
      `
      SELECT MAX(fol_pro) AS maximo FROM (
        SELECT fol_pro FROM dbo.PROYECTOS
        UNION ALL SELECT fol_pro FROM dbo.proyectos_proempleo
      ) u`,
      { type: QueryTypes.SELECT },
    );
    return (rows[0]?.maximo ?? 0) + 1;
  },

  async existeFolio(
    folio: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) AS total FROM (
        SELECT fol_pro FROM dbo.PROYECTOS WHERE fol_pro = :folio
        UNION ALL SELECT fol_pro FROM dbo.proyectos_proempleo ${transaction ? "WITH (UPDLOCK, HOLDLOCK)" : ""} WHERE fol_pro = :folio
      ) u`,
      { type: QueryTypes.SELECT, replacements: { folio }, transaction },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async crear(
    data: GuardarProyectoInput,
    nombreBanco: string,
    meses: number,
    usuario: string,
    transaction: Transaction,
  ) {
    const [iniAnio, iniMes, iniDia] = data.fecini_pro.split("-").map(Number);
    const [terAnio, terMes, terDia] = data.fecter_pro.split("-").map(Number);
    await sequelize.query(
      `
      INSERT INTO dbo.proyectos_proempleo
        (fol_pro, nom_pro, rutint_pro, ruteje_pro, reg_pro, ciu_pro, com_pro, obj_pro, imp_pro,
         mes_pro, emp_pro, fecini_pro, fecter_pro, rutres_pro, mon_pro, jor_pro, ano_pro, banco_pro, coberturaAdmin,
         subtitulo_mar, item_mar, linea_mar, corr_mar, est_pro, usu_cre, fec_cre)
      VALUES
        (:folio, :nombre, :intermediario, :ejecutor, :region, :ciudad, :comuna, :objetivo, :impacto,
         :meses, :beneficiarios, DATEFROMPARTS(:iniAnio, :iniMes, :iniDia), DATEFROMPARTS(:terAnio, :terMes, :terDia),
         :responsable, :monto, :jornada, :anio, :banco, :coberturaAdmin,
         0, 0, 0, 0, 'ACTIVO', :usuario, GETDATE())`,
      {
        type: QueryTypes.INSERT,
        replacements: {
          folio: data.fol_pro,
          nombre: nombreBanco,
          intermediario: data.rutint_pro,
          ejecutor: data.ruteje_pro,
          region: data.reg_pro,
          ciudad: data.ciu_pro,
          comuna: data.com_pro,
          objetivo: data.obj_pro,
          impacto: data.imp_pro,
          meses,
          beneficiarios: data.emp_pro,
          iniAnio,
          iniMes,
          iniDia,
          terAnio,
          terMes,
          terDia,
          responsable: data.rutres_pro,
          monto: data.mon_pro,
          jornada: data.jor_pro,
          anio: data.ano_pro,
          banco: data.banco_pro,
          coberturaAdmin: Number(data.coberturaAdmin ?? false),
          usuario,
        },
        transaction,
      },
    );
  },

  async actualizar(
    folio: number,
    data: GuardarProyectoInput,
    nombreBanco: string,
    meses: number,
    usuario: string,
    transaction: Transaction,
  ) {
    const [iniAnio, iniMes, iniDia] = data.fecini_pro.split("-").map(Number);
    const [terAnio, terMes, terDia] = data.fecter_pro.split("-").map(Number);
    await sequelize.query(
      `
      UPDATE dbo.proyectos_proempleo SET
        nom_pro = :nombre, rutint_pro = :intermediario, ruteje_pro = :ejecutor,
        reg_pro = :region, ciu_pro = :ciudad, com_pro = :comuna, obj_pro = :objetivo, imp_pro = :impacto,
        mes_pro = :meses, emp_pro = :beneficiarios,
        fecini_pro = DATEFROMPARTS(:iniAnio, :iniMes, :iniDia), fecter_pro = DATEFROMPARTS(:terAnio, :terMes, :terDia),
        rutres_pro = :responsable, mon_pro = :monto, jor_pro = :jornada, ano_pro = :anio, banco_pro = :banco,
        coberturaAdmin = :coberturaAdmin,
        usu_mod = :usuario, fec_mod = GETDATE()
      WHERE fol_pro = :folio`,
      {
        type: QueryTypes.UPDATE,
        replacements: {
          folio,
          nombre: nombreBanco,
          intermediario: data.rutint_pro,
          ejecutor: data.ruteje_pro,
          region: data.reg_pro,
          ciudad: data.ciu_pro,
          comuna: data.com_pro,
          objetivo: data.obj_pro,
          impacto: data.imp_pro,
          meses,
          beneficiarios: data.emp_pro,
          iniAnio,
          iniMes,
          iniDia,
          terAnio,
          terMes,
          terDia,
          responsable: data.rutres_pro,
          monto: data.mon_pro,
          jornada: data.jor_pro,
          anio: data.ano_pro,
          banco: data.banco_pro,
          coberturaAdmin: Number(data.coberturaAdmin ?? false),
          usuario,
        },
        transaction,
      },
    );
  },

  async reemplazarGastos(
    folio: number,
    gastos: GastoProyectoInput[],
    transaction: Transaction,
    montoAsignado: string,
  ) {
    const replacements = { folio, origen: "proempleo" };
    const montos = await sequelize.query<{
      item: number;
      minimo: string;
      presupuesto: string;
    }>(
      `
      ${montosProyectoSql}
      SELECT item, CONVERT(VARCHAR(40), gastado) minimo,
        CONVERT(VARCHAR(40), presupuesto) presupuesto
      FROM montos
    `,
      { type: QueryTypes.SELECT, replacements, transaction },
    );
    const minimoPorItem = new Map(
      montos.map((fila) => [fila.item, fila.minimo]),
    );

    const presupuestos = new Map(
      montos.map((fila) => [fila.item, BigInt(fila.presupuesto)]),
    );
    for (const gasto of gastos)
      presupuestos.set(gasto.corr_itemGas, BigInt(gasto.mon_proitemgas));
    const total = [...presupuestos.values()].reduce(
      (suma, monto) => suma + monto,
      0n,
    );
    if (total > BigInt(montoAsignado)) {
      throw new AppError(
        "El presupuesto distribuido supera el monto asignado por los decretos.",
        409,
      );
    }

    for (const gasto of gastos) {
      if (
        BigInt(gasto.mon_proitemgas) <
        BigInt(minimoPorItem.get(gasto.corr_itemGas) ?? "0")
      ) {
        throw new AppError(
          "El presupuesto del ítem no puede ser menor que el gasto ya registrado.",
          409,
        );
      }
      const partida = { folio, item: gasto.corr_itemGas };
      await guardarPresupuesto(
        { ...partida, monto: gasto.mon_proitemgas },
        transaction,
      );
    }
  },

  async actualizarEstado(
    folio: number,
    estado: EstadoProyecto,
    aprobacion: { usuario?: string; codigo?: string },
    transaction: Transaction,
  ) {
    await sequelize.query(
      `UPDATE dbo.proyectos_proempleo
       SET estado_proyecto = :estado, usu_apr = COALESCE(:usuario, usu_apr),
           key_imp = COALESCE(:codigo, key_imp)
       WHERE fol_pro = :folio`,
      {
        replacements: {
          folio,
          estado,
          usuario: aprobacion.usuario ?? null,
          codigo: aprobacion.codigo ?? null,
        },
        transaction,
      },
    );
  },

  async eliminar(folio: number, usuario: string, transaction: Transaction) {
    await sequelize.query(
      `
      UPDATE dbo.proyectos_proempleo SET est_pro = 'ELIMINADO', usu_eli = :usuario, fec_eli = GETDATE()
      WHERE fol_pro = :folio`,
      {
        type: QueryTypes.UPDATE,
        replacements: { folio, usuario },
        transaction,
      },
    );
  },

  async aniosProgramas(): Promise<number[]> {
    const rows = await sequelize.query<{ ano_mar: number }>(
      `
      WITH programas AS (${marcos})
      SELECT ano_mar FROM programas WHERE ano_mar IS NOT NULL AND est_mar = 'ACTIVO'
      GROUP BY ano_mar ORDER BY ano_mar DESC`,
      { type: QueryTypes.SELECT },
    );
    return rows.map((row) => row.ano_mar);
  },

  intermediarios(
    comuna?: number,
    region?: number,
  ): Promise<IntermediarioCatalogo[]> {
    return sequelize.query<IntermediarioCatalogo>(
      `
      SELECT rut_int, dig_int, nom_int, com_int FROM (${unionIntermediarios}) i
      WHERE (i.Est_int IS NULL OR RTRIM(i.Est_int) <> 'ELIMINADO')
      ${comuna === undefined ? "" : "AND i.com_int = :comuna"}
      ${region === undefined ? "" : "AND i.reg_int = :region"}
      ORDER BY i.nom_int, i.rut_int`,
      { type: QueryTypes.SELECT, replacements: { comuna, region } },
    );
  },

  ejecutores(comuna?: number, region?: number): Promise<EjecutorCatalogo[]> {
    return sequelize.query<EjecutorCatalogo>(
      `
      SELECT rut_eje, dig_eje, nom_eje, com_eje FROM (${unionEjecutores}) e
      WHERE (e.Est_eje IS NULL OR RTRIM(e.Est_eje) <> 'ELIMINADO')
      ${comuna === undefined ? "" : "AND e.com_eje = :comuna"}
      ${region === undefined ? "" : "AND e.reg_eje = :region"}
      ORDER BY e.nom_eje, e.rut_eje`,
      { type: QueryTypes.SELECT, replacements: { comuna, region } },
    );
  },

  responsables(
    comuna?: number,
    region?: number,
  ): Promise<ResponsableCatalogo[]> {
    return sequelize.query<ResponsableCatalogo>(
      `
      SELECT rut_res, dig_res, nom_res, pat_res, mat_res, car_res, tel_res, ema_res, com_res, origen
      FROM (${unionResponsables}) r
      WHERE (r.Est_res IS NULL OR RTRIM(r.Est_res) <> 'ELIMINADO')
      ${comuna === undefined ? "" : "AND r.com_res = :comuna"}
      ${region === undefined ? "" : "AND r.reg_res = :region"}
      ORDER BY r.nom_res, r.rut_res`,
      { type: QueryTypes.SELECT, replacements: { comuna, region } },
    );
  },

  async existeIntermediario(rut: number, comuna?: number): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) AS total FROM (${unionIntermediarios}) i
      WHERE i.rut_int = :rut AND (i.Est_int IS NULL OR RTRIM(i.Est_int) <> 'ELIMINADO')
      ${comuna === undefined ? "" : "AND i.com_int = :comuna"}`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut, comuna },
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async existeEjecutor(rut: number, comuna?: number): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) AS total FROM (${unionEjecutores}) e
      WHERE e.rut_eje = :rut AND (e.Est_eje IS NULL OR RTRIM(e.Est_eje) <> 'ELIMINADO')
      ${comuna === undefined ? "" : "AND e.com_eje = :comuna"}`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut, comuna },
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async existeResponsable(
    rut: number,
    comuna?: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) AS total FROM (${unionResponsables}) r
      WHERE r.rut_res = :rut
      ${comuna === undefined ? "" : "AND r.com_res = :comuna AND (r.Est_res IS NULL OR RTRIM(r.Est_res) <> 'ELIMINADO')"}`,
      {
        type: QueryTypes.SELECT,
        replacements: { rut, comuna },
        transaction,
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  async crearResponsable(
    rut: { cuerpo: number; dv: string },
    data: {
      nom_res: string;
      car_res: string | null;
      ema_res: string | null;
      fax_res: string | null;
      tel_res: string | null;
      reg_res: number;
      ciu_res: number;
      com_res: number;
    },
    usuario: string,
    transaction: Transaction,
  ) {
    await sequelize.query(
      `
      INSERT INTO dbo.responsables_proempleo
        (rut_res, dig_res, nom_res, pat_res, mat_res, dir_res, reg_res, ciu_res, com_res,
         tel_res, civ_res, nac_res, usu_cre, fec_cre, Est_res, fax_res, ema_res, car_res)
      VALUES
        (:rut, :dv, :nom, '', '', NULL, :region, :ciudad, :comuna,
         :telefono, '', '', :usuario, GETDATE(), 'ACTIVO', :fax, :email, :cargo)`,
      {
        type: QueryTypes.INSERT,
        replacements: {
          rut: rut.cuerpo,
          dv: rut.dv,
          nom: data.nom_res,
          region: data.reg_res,
          ciudad: data.ciu_res,
          comuna: data.com_res,
          telefono: data.tel_res,
          usuario,
          fax: data.fax_res,
          email: data.ema_res,
          cargo: data.car_res,
        },
        transaction,
      },
    );
  },

  async comunaValida(
    region: number,
    ciudad: number,
    comuna: number,
  ): Promise<boolean> {
    const rows = await sequelize.query<{ total: number }>(
      `
      SELECT COUNT(*) AS total
      FROM dbo.COMUNAS co JOIN dbo.CIUDADES ci ON ci.cod_ciu = co.cod_ciu
      WHERE co.cod_com = :comuna AND co.cod_ciu = :ciudad AND ci.cod_reg = :region`,
      {
        type: QueryTypes.SELECT,
        replacements: { region, ciudad, comuna },
      },
    );
    return (rows[0]?.total ?? 0) > 0;
  },

  ciudades(region: number) {
    return sequelize.query<{ cod_ciu: number; nom_ciu: string }>(
      `
      SELECT cod_ciu, nom_ciu FROM dbo.CIUDADES WHERE cod_reg = :region ORDER BY nom_ciu`,
      {
        type: QueryTypes.SELECT,
        replacements: { region },
      },
    );
  },

  comunas(filtros: { region?: number; ciudad?: number }) {
    const where = [
      ...(filtros.region === undefined ? [] : ["ci.cod_reg = :region"]),
      ...(filtros.ciudad === undefined ? [] : ["co.cod_ciu = :ciudad"]),
    ];
    return sequelize.query<{
      cod_com: number;
      nom_com: string;
      cod_ciu: number | null;
    }>(
      `
      SELECT co.cod_com, co.nom_com, co.cod_ciu
      FROM dbo.COMUNAS co JOIN dbo.CIUDADES ci ON ci.cod_ciu = co.cod_ciu
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY co.nom_com`,
      {
        type: QueryTypes.SELECT,
        replacements: { region: filtros.region, ciudad: filtros.ciudad },
      },
    );
  },
};
