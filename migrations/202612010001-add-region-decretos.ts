import { DataTypes, type QueryInterface } from "sequelize";

const tablas = ["DECRETOS", "decretos_proempleo"];

export async function up(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    for (const tableName of tablas) {
      await qi.addColumn(
        { schema: "dbo", tableName },
        "reg_dec",
        {
          type: DataTypes.INTEGER,
          allowNull: true,
        },
        { transaction },
      );
    }
  });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.sequelize.transaction(async (transaction) => {
    for (const tableName of tablas) {
      await qi.removeColumn({ schema: "dbo", tableName }, "reg_dec", {
        transaction,
      });
    }
  });
}
