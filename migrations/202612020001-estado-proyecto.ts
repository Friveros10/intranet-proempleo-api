import type { QueryInterface } from "sequelize";

export async function up(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    await qi.sequelize.query(`
      ALTER TABLE dbo.proyectos_proempleo ADD estado_proyecto NVARCHAR(32) NOT NULL
        CONSTRAINT DF_proyectos_proempleo_estado_proyecto DEFAULT N'En revisión' WITH VALUES;
    `, { transaction });
    await qi.sequelize.query(`
      ALTER TABLE dbo.proyectos_proempleo ADD CONSTRAINT CK_proyectos_proempleo_estado_proyecto
        CHECK (estado_proyecto IN (N'En revisión', N'Revisado', N'Aprobado', N'Modificación autorizada'));
    `, { transaction });
  });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    await qi.sequelize.query(`
      ALTER TABLE dbo.proyectos_proempleo DROP CONSTRAINT
        CK_proyectos_proempleo_estado_proyecto, DF_proyectos_proempleo_estado_proyecto;
      ALTER TABLE dbo.proyectos_proempleo DROP COLUMN estado_proyecto;
    `, { transaction });
  });
}
