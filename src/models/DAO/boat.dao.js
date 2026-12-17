import BoatModel from "../boats.model.js";

class BoatDao {
  async createBoat(boatData) {
    const boat = new BoatModel(boatData);
    return await boat.save();
  }

  async findById(id) {
    return await BoatModel.findById(id);
  }

  // Barcos donde el usuario es creador, propietario o esta autorizado
  async findByUserId(userId) {
    return await BoatModel.find({
      $or: [
        { createdBy: userId },
        { owners: userId },
        { authorizedUsers: userId },
      ],
    }).sort({ boatName: 1 });
  }
}

export default new BoatDao();
