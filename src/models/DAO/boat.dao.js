import BoatModel from "../boats.model.js";

const POPULATE_USERS = [
  { path: "owners", select: "userName" },
  { path: "authorizedUsers", select: "userName" },
];

class BoatDao {
  async createBoat(boatData) {
    const boat = new BoatModel(boatData);
    await boat.save();
    return await boat.populate(POPULATE_USERS);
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
    })
      .sort({ boatName: 1 })
      .populate(POPULATE_USERS);
  }

  async save(boat) {
    await boat.save();
    return await boat.populate(POPULATE_USERS);
  }

  async findByCreator(userId) {
    return await BoatModel.find({ createdBy: userId });
  }

  async removeUserFromAll(userId) {
    return await BoatModel.updateMany(
      { $or: [{ owners: userId }, { authorizedUsers: userId }] },
      { $pull: { owners: userId, authorizedUsers: userId } }
    );
  }

  async delete(id) {
    return await BoatModel.findByIdAndDelete(id);
  }
}

export default new BoatDao();
