import type { QueryInterface } from "sequelize";
import { atributosObsDetRendicion } from "../src/models/ObsDetRendicion.model";

const tabla = { schema: "dbo", tableName: "obsdetrendicion_proempleo" };

export async function up(qi: QueryInterface): Promise<void> {
  await qi.createTable(tabla, atributosObsDetRendicion);
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.dropTable(tabla);
}
