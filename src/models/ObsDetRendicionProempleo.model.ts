import { Model } from "sequelize";
import { sequelize } from "../database/sequelize";
import {
  atributosObsDetRendicion,
  type CrearObsDetRendicion,
  type ObsDetRendicion,
} from "./ObsDetRendicion.model";

export class ObsDetRendicionProempleoModel extends Model<ObsDetRendicion, CrearObsDetRendicion> {}
ObsDetRendicionProempleoModel.init(atributosObsDetRendicion, {
  sequelize,
  schema: "dbo",
  tableName: "obsdetrendicion_proempleo",
  timestamps: false,
});
