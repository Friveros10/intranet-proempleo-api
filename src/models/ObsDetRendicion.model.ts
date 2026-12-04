import { DataTypes, Model, type ModelAttributes, type Optional } from "sequelize";
import { sequelize } from "../database/sequelize";

export interface ObsDetRendicion {
  id_obsren: number;
  corr_detren: number | null;
  est_obsren: string | null;
  obs_obsren: string | null;
  fec_crea: Date | null;
  usu_crea: string | null;
}

export type CrearObsDetRendicion = Optional<ObsDetRendicion, "id_obsren">;

export const atributosObsDetRendicion = {
  id_obsren: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
  corr_detren: { type: DataTypes.INTEGER, allowNull: true },
  est_obsren: { type: "VARCHAR(20)", allowNull: true },
  obs_obsren: { type: "VARCHAR(500)", allowNull: true },
  fec_crea: { type: "DATETIME", allowNull: true },
  usu_crea: { type: "VARCHAR(20)", allowNull: true },
} satisfies ModelAttributes<Model<ObsDetRendicion>, ObsDetRendicion>;

export class ObsDetRendicionModel extends Model<ObsDetRendicion, CrearObsDetRendicion> {}
ObsDetRendicionModel.init(atributosObsDetRendicion, {
  sequelize,
  schema: "dbo",
  tableName: "OBSDETRENDICION",
  timestamps: false,
});
