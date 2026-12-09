import { QueryInterface, QueryTypes } from "sequelize";
// Catálogo de la primera instalación del control de acceso.
const permisosProempleo = [
  {"modulo":"Auditoría documental","codigo":"AUD_VER","accion":"Consultar su región habilitada"},
  {"modulo":"Auditoría documental","codigo":"AUD_GLOBAL","accion":"Consultar todas las regiones"},
  {"modulo":"Auditoría documental","codigo":"AUD_CARGA","accion":"Cargar documentos"},
  {"modulo":"Auditoría documental","codigo":"AUD_REV","accion":"Revisar documentos"},
  {"modulo":"Banco de proyectos","codigo":"BAN_VER","accion":"Consultar"},
  {"modulo":"Banco de proyectos","codigo":"BAN_CREAR","accion":"Crear"},
  {"modulo":"Banco de proyectos","codigo":"BAN_EDIT","accion":"Editar"},
  {"modulo":"Banco de proyectos","codigo":"BAN_ELIM","accion":"Eliminar"},
  {"modulo":"Beneficiarios","codigo":"BEN_VERALL","accion":"Consultar todos"},
  {"modulo":"Beneficiarios","codigo":"BEN_VERCOM","accion":"Consultar su región"},
  {"modulo":"Beneficiarios","codigo":"BEN_CREAR","accion":"Crear (incluye consulta RSH)"},
  {"modulo":"Beneficiarios","codigo":"BEN_COMPF","accion":"Completar ficha"},
  {"modulo":"Beneficiarios","codigo":"BEN_ELIM","accion":"Eliminar"},
  {"modulo":"Configuración","codigo":"CFG_FLUJO","accion":"Consultar flujos regionales"},
  {"modulo":"Configuración","codigo":"CFG_EDIT","accion":"Editar flujos y períodos"},
  {"modulo":"Configuración","codigo":"CFG_ROLES","accion":"Administrar roles y perfiles (exclusivo de ADMIN)"},
  {"modulo":"Decretos de Hacienda","codigo":"HAC_VER","accion":"Consultar"},
  {"modulo":"Decretos de Hacienda","codigo":"HAC_CREAR","accion":"Crear"},
  {"modulo":"Decretos de Hacienda","codigo":"HAC_EDIT","accion":"Editar"},
  {"modulo":"Decretos y resoluciones","codigo":"DEC_VER","accion":"Consultar"},
  {"modulo":"Decretos y resoluciones","codigo":"DEC_CREAR","accion":"Crear"},
  {"modulo":"Decretos y resoluciones","codigo":"DEC_EDIT","accion":"Editar"},
  {"modulo":"Decretos y resoluciones","codigo":"DEC_VINC","accion":"Vincular proyectos"},
  {"modulo":"Decretos y resoluciones","codigo":"DEC_DESV","accion":"Desvincular proyectos"},
  {"modulo":"Detalle de gastos","codigo":"GAS_VER","accion":"Consultar"},
  {"modulo":"Detalle de gastos","codigo":"GAS_CREAR","accion":"Crear"},
  {"modulo":"Detalle de gastos","codigo":"GAS_EDIT","accion":"Editar"},
  {"modulo":"Detalle de gastos","codigo":"GAS_ELIM","accion":"Eliminar"},
  {"modulo":"Detalle de gastos","codigo":"GAS_REV","accion":"Gestionar observaciones"},
  {"modulo":"Detalle de reintegros","codigo":"REI_VER","accion":"Consultar"},
  {"modulo":"Detalle de reintegros","codigo":"REI_CREAR","accion":"Crear"},
  {"modulo":"Detalle de reintegros","codigo":"REI_EDIT","accion":"Editar"},
  {"modulo":"Detalle de reintegros","codigo":"REI_ELIM","accion":"Eliminar"},
  {"modulo":"Ejecutores","codigo":"EJE_VER","accion":"Consultar"},
  {"modulo":"Ejecutores","codigo":"EJE_RESP","accion":"Crear responsable"},
  {"modulo":"Ejecutores","codigo":"EJE_CREAR","accion":"Crear"},
  {"modulo":"Ejecutores","codigo":"EJE_EDIT","accion":"Editar"},
  {"modulo":"Gestión de archivos","codigo":"CON_VER","accion":"Consultar"},
  {"modulo":"Gestión de archivos","codigo":"CON_CREAR","accion":"Crear"},
  {"modulo":"Gestión de archivos","codigo":"CON_ESTADO","accion":"Avanzar estado"},
  {"modulo":"Inicio","codigo":"DAS_VER","accion":"Ver indicadores"},
  {"modulo":"Inicio","codigo":"DAS_GLOBAL","accion":"Ver indicadores nacionales"},
  {"modulo":"Intermediarios","codigo":"INT_VER","accion":"Consultar"},
  {"modulo":"Intermediarios","codigo":"INT_RESP","accion":"Crear responsable"},
  {"modulo":"Intermediarios","codigo":"INT_CREAR","accion":"Crear"},
  {"modulo":"Intermediarios","codigo":"INT_EDIT","accion":"Editar"},
  {"modulo":"Ley de Presupuesto","codigo":"MAR_VER","accion":"Consultar"},
  {"modulo":"Ley de Presupuesto","codigo":"MAR_CREAR","accion":"Crear"},
  {"modulo":"Ley de Presupuesto","codigo":"MAR_EDIT","accion":"Editar"},
  {"modulo":"Ley de Presupuesto","codigo":"MAR_ITEM","accion":"Guardar ítems presupuestarios"},
  {"modulo":"Oficio de cobertura","codigo":"OFI_VER","accion":"Consultar"},
  {"modulo":"Oficio de cobertura","codigo":"OFI_CREAR","accion":"Crear"},
  {"modulo":"Oficio de cobertura","codigo":"OFI_COB","accion":"Guardar coberturas"},
  {"modulo":"Postergación listado","codigo":"POS_VER","accion":"Consultar"},
  {"modulo":"Postergación listado","codigo":"POS_CREAR","accion":"Registrar postergación"},
  {"modulo":"Postergación listado","codigo":"POS_ANULAR","accion":"Anular postergación"},
  {"modulo":"Proyectos","codigo":"PRO_VER","accion":"Consultar"},
  {"modulo":"Proyectos","codigo":"PRO_RESP","accion":"Crear responsable"},
  {"modulo":"Proyectos","codigo":"PRO_CREAR","accion":"Crear"},
  {"modulo":"Proyectos","codigo":"PRO_EDIT","accion":"Editar"},
  {"modulo":"Proyectos","codigo":"PRO_ESTADO","accion":"Marcar proyecto como revisado"},
  {"modulo":"Proyectos","codigo":"PRO_AUT","accion":"Autorizar edición"},
  {"modulo":"Proyectos","codigo":"PRO_APROB","accion":"Aprobar proyecto"},
  {"modulo":"Proyectos","codigo":"PRO_ELIM","accion":"Eliminar"},
  {"modulo":"Proyectos","codigo":"PRO_VINC","accion":"Vincular beneficiarios"},
  {"modulo":"Proyectos","codigo":"PRO_HOR","accion":"Editar horario"},
  {"modulo":"Proyectos","codigo":"PRO_DESV","accion":"Desvincular beneficiarios"},
  {"modulo":"Proyectos","codigo":"PRO_GLOBAL","accion":"Operar en todas las regiones"},
  {"modulo":"Reemplazos","codigo":"REM_VERALL","accion":"Consultar todas las regiones"},
  {"modulo":"Reemplazos","codigo":"REM_VERREG","accion":"Consultar su región"},
  {"modulo":"Reemplazos","codigo":"REM_CREAR","accion":"Crear solicitud"},
  {"modulo":"Reemplazos","codigo":"REM_APROB","accion":"Aprobar solicitud"},
  {"modulo":"Reemplazos","codigo":"REM_RECHAZ","accion":"Rechazar solicitud"},
  {"modulo":"Reemplazos","codigo":"REM_DOCAPR","accion":"Aprobar documentos"},
  {"modulo":"Reemplazos","codigo":"REM_DOCREC","accion":"Rechazar documentos"},
  {"modulo":"Reemplazos","codigo":"REM_FILTR","accion":"Filtrar por región"},
  {"modulo":"Reemplazos","codigo":"REM_CHECK","accion":"Ver y guardar checklist de aprobación"},
  {"modulo":"Reemplazos","codigo":"REM_ELIM","accion":"Eliminar solicitud"},
  {"modulo":"Reemplazos","codigo":"REM_DOC","accion":"Cargar y reemplazar documentos"},
  {"modulo":"Reemplazos","codigo":"REM_EXP","accion":"Exportar solicitudes"},
  {"modulo":"Reemplazos","codigo":"REM_TAB","accion":"Ver resumen de solicitudes"},
  {"modulo":"Reemplazos","codigo":"REM_LIBRE","accion":"Operar fuera del período regional"},
  {"modulo":"Registro de auditoría","codigo":"LOG_VER","accion":"Consultar registro"},
  {"modulo":"Transferencias y ordinarios","codigo":"TRA_VER","accion":"Consultar"},
  {"modulo":"Transferencias y ordinarios","codigo":"TRA_CREAR","accion":"Crear"},
  {"modulo":"Transferencias y ordinarios","codigo":"TRA_REG","accion":"Registrar transferencia"},
  {"modulo":"Transferencias y ordinarios","codigo":"TRA_EDIT","accion":"Editar transferencia"},
  {"modulo":"Usuarios","codigo":"USR_VER","accion":"Consultar"},
  {"modulo":"Usuarios","codigo":"USR_CREAR","accion":"Crear usuario"},
  {"modulo":"Usuarios","codigo":"USR_ELIM","accion":"Desactivar usuario"},
  {"modulo":"Usuarios","codigo":"USR_CLAVE","accion":"Restablecer contraseña"},
  {"modulo":"Usuarios","codigo":"USR_ASIG","accion":"Asignar perfiles (exclusivo de ADMIN)"},
  {"modulo":"Rendiciones","codigo":"FIN_GLOBAL","accion":"Operar en todas las regiones"},
  {"modulo":"Maestros","codigo":"MAE_GLOBAL","accion":"Consultar y operar en todas las regiones"},
] as const;

const tablas = [
  { nombre: "ROLES_proempleo", respaldo: "respaldo_perfiles_roles", columnas: "corr_rol, nom_rol, est_rol" },
  { nombre: "MENUS_proempleo", respaldo: "respaldo_perfiles_menus",
    columnas: "corr_men, cod_men, Nom_men, Tip_men, acc_men, tar_men, imagen, target_net, id_tip, url_net, url_spe, asp", identity: true },
  { nombre: "ROL_MENU_proempleo", respaldo: "respaldo_perfiles_rol_menu",
    columnas: "corr_RolMen, corr_rol, corr_men, acc_RolMen", identity: true },
];

const completosMinisterio = new Set([
  "MAR",
  "HAC",
  "OFI",
  "DEC",
  "TRA",
  "GAS",
  "REI",
  "BAN",
  "EJE",
  "INT",
  "CON",
]);
const proyectosCompartidos = [
  "PRO_VER",
  "PRO_CREAR",
  "PRO_EDIT",
  "PRO_VINC",
  "PRO_DESV",
];
const perfiles = [
  { id: 100, nombre: "ADMIN", permisos: permisosProempleo.map(({ codigo }) => codigo) },
  {
    id: 101,
    nombre: "MINISTERIO",
    permisos: [
      ...permisosProempleo
        .filter(({ codigo }) => completosMinisterio.has(codigo.split("_")[0]))
        .map(({ codigo }) => codigo),
      "REM_VERALL", "REM_APROB", "REM_RECHAZ", "REM_DOCAPR", "REM_DOCREC",
      "REM_FILTR", "REM_CHECK", "REM_EXP", "REM_TAB", "REM_LIBRE", "AUD_GLOBAL", "AUD_REV",
      ...proyectosCompartidos,
      "PRO_GLOBAL",
      "PRO_ELIM",
      "PRO_AUT",
      "FIN_GLOBAL",
      "MAE_GLOBAL",
      "DAS_VER",
      "DAS_GLOBAL",
    ],
  },
  {
    id: 102,
    nombre: "DELEGACIÓN",
    permisos: [
      "OFI_VER",
      "OFI_CREAR",
      "OFI_COB",
      "TRA_VER",
      "TRA_REG",
      "GAS_VER",
      "GAS_CREAR",
      "REI_VER",
      "REI_CREAR",
      "REM_VERREG", "REM_CREAR", "REM_DOC", "REM_EXP", "AUD_VER", "AUD_CARGA",
      ...proyectosCompartidos,
      "PRO_ESTADO",
      "EJE_VER",
      "EJE_CREAR",
      "INT_VER",
      "INT_CREAR",
      "DAS_VER",
    ],
  },
];
const exclusivosAdmin = permisosProempleo.filter(({ codigo }) => /^(USR|POS)_/.test(codigo) || codigo === "CFG_ROLES").map(({ codigo }) => codigo);

export async function up({ sequelize }: QueryInterface): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    for (const { nombre, respaldo, columnas } of tablas) {
      await sequelize.query(
        `SELECT ${columnas} INTO dbo.${respaldo} FROM dbo.${nombre} WITH (TABLOCKX, HOLDLOCK)`,
        { transaction },
      );
    }

    await sequelize.query(
      `CREATE TABLE dbo.respaldo_perfiles_estado (
         identidad_menus BIGINT NULL, identidad_rol_menu BIGINT NULL
       );
       INSERT INTO dbo.respaldo_perfiles_estado
       SELECT
         (SELECT CONVERT(BIGINT, last_value) FROM sys.identity_columns WHERE object_id = OBJECT_ID('dbo.MENUS_proempleo')),
         (SELECT CONVERT(BIGINT, last_value) FROM sys.identity_columns WHERE object_id = OBJECT_ID('dbo.ROL_MENU_proempleo'));`,
      { transaction },
    );

    for (const { id, nombre } of perfiles) {
      await sequelize.query(
        "IF EXISTS (SELECT 1 FROM dbo.ROLES_proempleo WHERE corr_rol = :id) " +
          "UPDATE dbo.ROLES_proempleo SET nom_rol = :nombre, est_rol = :estado WHERE corr_rol = :id " +
          "ELSE INSERT INTO dbo.ROLES_proempleo (corr_rol, nom_rol, est_rol) VALUES (:id, :nombre, :estado)",
        { replacements: { id, nombre, estado: "ACTIVO" }, transaction },
      );
    }

    for (const { codigo, modulo, accion } of permisosProempleo) {
      await sequelize.query(
        "IF EXISTS (SELECT 1 FROM dbo.MENUS_proempleo WHERE cod_men = :codigo) " +
          "UPDATE dbo.MENUS_proempleo SET Tip_men = :modulo, Nom_men = :accion WHERE cod_men = :codigo " +
          "ELSE INSERT INTO dbo.MENUS_proempleo (cod_men, Tip_men, Nom_men) VALUES (:codigo, :modulo, :accion)",
        { replacements: { codigo, modulo, accion }, transaction },
      );
    }

    await sequelize.query(
      `DELETE rm FROM dbo.ROL_MENU_proempleo rm
       LEFT JOIN dbo.MENUS_proempleo m ON m.corr_men = rm.corr_men
       WHERE rm.corr_rol IN (101, 102)
         OR (rm.corr_rol <> 100 AND m.cod_men IN (:exclusivosAdmin));`,
      { replacements: { exclusivosAdmin }, transaction },
    );

    for (const { id, permisos } of perfiles) {
      const codigos = permisos;
      await sequelize.query(
        "UPDATE rm SET acc_RolMen = 'SI' FROM dbo.ROL_MENU_proempleo rm " +
          "JOIN dbo.MENUS_proempleo m ON m.corr_men = rm.corr_men WHERE rm.corr_rol = :id AND m.cod_men IN (:codigos); " +
          "INSERT INTO dbo.ROL_MENU_proempleo (corr_rol, corr_men, acc_RolMen) " +
          "SELECT :id, m.corr_men, 'SI' FROM dbo.MENUS_proempleo m WHERE m.cod_men IN (:codigos) " +
          "AND NOT EXISTS (SELECT 1 FROM dbo.ROL_MENU_proempleo rm WHERE rm.corr_rol = :id AND rm.corr_men = m.corr_men)",
        { replacements: { id, codigos }, transaction },
      );
    }
  });
}

export async function down({ sequelize }: QueryInterface): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    const [estado] = await sequelize.query<{ respaldo: number; identidad_menus: number | null; identidad_rol_menu: number | null }>(
      `SELECT identidad_menus, identidad_rol_menu,
         CASE WHEN OBJECT_ID('dbo.respaldo_perfiles_roles', 'U') IS NOT NULL
           AND OBJECT_ID('dbo.respaldo_perfiles_menus', 'U') IS NOT NULL
           AND OBJECT_ID('dbo.respaldo_perfiles_rol_menu', 'U') IS NOT NULL
         THEN 1 ELSE 0 END AS respaldo
       FROM dbo.respaldo_perfiles_estado`,
      { transaction, type: QueryTypes.SELECT },
    );
    if (!estado?.respaldo) {
      throw new Error("Esta instalación se consolidó sin una copia previa. Recupere las tablas de permisos desde el respaldo anterior al cambio.");
    }

    await sequelize.query(
      `IF EXISTS (
         SELECT 1 FROM dbo.users_proempleo u
         JOIN dbo.ROLES_proempleo r ON r.corr_rol = u.corr_rol
         LEFT JOIN dbo.respaldo_perfiles_roles anterior ON anterior.corr_rol = r.corr_rol
         WHERE anterior.corr_rol IS NULL
       ) THROW 50001, 'Hay usuarios con perfiles creados después de la migración.', 1;`,
      { transaction },
    );
    for (const { nombre } of [...tablas].reverse()) {
      await sequelize.query(`DELETE FROM dbo.${nombre}`, { transaction });
    }
    for (const { nombre, respaldo, columnas, identity } of tablas) {
      await sequelize.query(
        `${identity ? `SET IDENTITY_INSERT dbo.${nombre} ON;` : ""}
         BEGIN TRY
           INSERT INTO dbo.${nombre} (${columnas}) SELECT ${columnas} FROM dbo.${respaldo};
         END TRY
         BEGIN CATCH
           ${identity ? `SET IDENTITY_INSERT dbo.${nombre} OFF;` : ""}
           THROW;
         END CATCH;
         ${identity ? `SET IDENTITY_INSERT dbo.${nombre} OFF;` : ""}
         DROP TABLE dbo.${respaldo};`,
        { transaction },
      );
    }
    for (const [nombre, valor] of [["MENUS_proempleo", estado.identidad_menus], ["ROL_MENU_proempleo", estado.identidad_rol_menu]] as const) {
      await sequelize.query(`DBCC CHECKIDENT ('dbo.${nombre}', RESEED, :valor) WITH NO_INFOMSGS`, {
        replacements: { valor: Number(valor ?? 0) }, transaction,
      });
    }
    await sequelize.query("DROP TABLE dbo.respaldo_perfiles_estado", { transaction });
  });
}
