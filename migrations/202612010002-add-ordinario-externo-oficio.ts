import { DataTypes, type QueryInterface } from 'sequelize';

const tabla = { schema: 'dbo', tableName: 'ordOficob_proempleo' };

export async function up(qi: QueryInterface): Promise<void> {
  await qi.addColumn(tabla, 'ordext_ofi', { type: DataTypes.STRING(50), allowNull: true });
}

export async function down(qi: QueryInterface): Promise<void> {
  await qi.removeColumn(tabla, 'ordext_ofi');
}
