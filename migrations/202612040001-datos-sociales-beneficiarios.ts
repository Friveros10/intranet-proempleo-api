import { DataTypes, QueryTypes, type QueryInterface, type Transaction } from 'sequelize';

const tabla = { schema: 'dbo', tableName: 'beneficiarios_proempleo' };

const selectProempleo = (datosSociales: boolean) => `
    SELECT
      p.rutBeneficiario AS rut_ben,
      CAST(p.digitoVerificador AS NVARCHAR(1)) AS dig_ben,
      CAST(p.nombres AS NVARCHAR(255)) AS nom_ben,
      CAST(p.apellidoPaterno AS NVARCHAR(255)) AS pat_ben,
      CAST(p.apellidoMaterno AS NVARCHAR(255)) AS mat_ben,
      CAST(p.direccion AS NVARCHAR(255)) AS dir_ben,
      p.idRegion AS reg_ben,
      p.idCiudad AS ciu_ben,
      p.idComuna AS com_ben,
      CAST(NULL AS NVARCHAR(50)) AS civ_ben,
      CONVERT(VARCHAR(10), p.fechaNacimiento, 23) AS fecnac_ben,
      CAST(p.sexo AS NVARCHAR(255)) AS sex_ben,
      CAST(NULL AS NVARCHAR(255)) AS est_ben,
      CAST(p.etnia AS NVARCHAR(255)) AS etn_ben,
      CAST(p.telefono AS NVARCHAR(255)) AS tel_ben,
      CAST(p.celular AS NVARCHAR(255)) AS cel_ben,
      CAST(p.email AS NVARCHAR(255)) AS email_ben,
      p.status, p.statusFicha,
      CAST('proempleo' AS NVARCHAR(10)) AS origen${datosSociales
        ? ', CAST(p.nivelEducacional AS NVARCHAR(255)) AS nivedu_ben, p.bne, p.discapacidad'
        : ''}
    FROM dbo.beneficiarios_proempleo p`;

const selectLegacy = (datosSociales: boolean) => `
    SELECT
      b.rut_ben,
      CAST(b.dig_ben AS NVARCHAR(1)) AS dig_ben,
      CAST(b.nom_ben AS NVARCHAR(255)) AS nom_ben,
      CAST(b.pat_ben AS NVARCHAR(255)) AS pat_ben,
      CAST(b.mat_ben AS NVARCHAR(255)) AS mat_ben,
      CAST(b.dir_ben AS NVARCHAR(255)) AS dir_ben,
      b.reg_ben, b.ciu_ben, b.com_ben, b.civ_ben,
      CONVERT(VARCHAR(10), b.fecnac_ben, 23) AS fecnac_ben,
      CAST(b.sex_ben AS NVARCHAR(255)) AS sex_ben,
      CAST(b.est_ben AS NVARCHAR(255)) AS est_ben,
      CAST(b.etn_ben AS NVARCHAR(255)) AS etn_ben,
      CAST(b.tel_ben AS NVARCHAR(255)) AS tel_ben,
      CAST(b.cel_ben AS NVARCHAR(255)) AS cel_ben,
      CAST(' ' AS NVARCHAR(255)) AS email_ben,
      1 AS status, 2 AS statusFicha,
      CAST('historico' AS NVARCHAR(10)) AS origen${datosSociales
        ? ', CAST(b.nivedu_ben AS NVARCHAR(255)) AS nivedu_ben, CAST(NULL AS BIT) AS bne, CAST(NULL AS BIT) AS discapacidad'
        : ''}
    FROM dbo.BENEFICIARIOS b`;

async function consultaBeneficiarios(
  queryInterface: QueryInterface,
  datosSociales = false,
  transaction?: Transaction,
): Promise<string> {
  const [row] = await queryInterface.sequelize.query<{ existe: number }>(
    `SELECT CASE WHEN OBJECT_ID('dbo.BENEFICIARIOS', 'U') IS NULL THEN 0 ELSE 1 END AS existe`,
    { type: QueryTypes.SELECT, transaction },
  );
  return row.existe === 1
    ? `${selectLegacy(datosSociales)}\n    UNION ALL\n${selectProempleo(datosSociales)}`
    : selectProempleo(datosSociales);
}

export async function up(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    await qi.addColumn(tabla, 'bne', { type: DataTypes.BOOLEAN, allowNull: true }, { transaction });
    await qi.addColumn(tabla, 'discapacidad', { type: DataTypes.BOOLEAN, allowNull: true }, { transaction });
    const consulta = await consultaBeneficiarios(qi, true, transaction);
    await qi.sequelize.query(`ALTER VIEW dbo.beneficiarios_consulta AS ${consulta}`, { transaction });
  });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    const consulta = await consultaBeneficiarios(qi, false, transaction);
    await qi.sequelize.query(`ALTER VIEW dbo.beneficiarios_consulta AS ${consulta}`, { transaction });
    await qi.removeColumn(tabla, 'discapacidad', { transaction });
    await qi.removeColumn(tabla, 'bne', { transaction });
  });
}
