import { DataTypes, type QueryInterface } from "sequelize";

const tabla = { tableName: "benpro_proempleo", schema: "dbo" };

export async function up(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    await qi.addColumn(tabla, "funcion_benpro", {
      type: DataTypes.STRING(250), allowNull: true,
    }, { transaction });
    await qi.addColumn(tabla, "lugar_benpro", {
      type: DataTypes.STRING(250), allowNull: true,
    }, { transaction });
  });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    await qi.removeColumn(tabla, "lugar_benpro", { transaction });
    await qi.removeColumn(tabla, "funcion_benpro", { transaction });
  });
}
