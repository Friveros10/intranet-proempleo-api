import { DataTypes, type QueryInterface } from "sequelize";

const tablas = ["ordOficob_proempleo", "proyectos_proempleo"];

export async function up(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    for (const tableName of tablas) {
      await qi.addColumn({ tableName, schema: "dbo" }, "coberturaAdmin", {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      }, { transaction });
    }
  });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    for (const tableName of tablas) {
      await qi.removeColumn({ tableName, schema: "dbo" }, "coberturaAdmin", { transaction });
    }
  });
}
