import VoyageModel from "../voyages.model.js";

const POPULATE_FIELDS = [
  { path: "skipper", select: "userName" },
  { path: "createdBy", select: "userName" },
  { path: "crewMembers", select: "userName" },
  { path: "boatId", select: "boatName boatType" },
];

class VoyageDao {
  async create(voyageData) {
    const voyage = new VoyageModel(voyageData);
    return await voyage.save();
  }

  async findById(id) {
    return await VoyageModel.findById(id);
  }

  async findByIdPopulated(id) {
    return await VoyageModel.findById(id).populate(POPULATE_FIELDS);
  }

  // Navegadas donde el usuario es creador, skipper o tripulante
  async findByUserId(userId) {
    return await VoyageModel.find({
      $or: [{ createdBy: userId }, { skipper: userId }, { crewMembers: userId }],
    })
      .sort({ departure: -1 })
      .populate(POPULATE_FIELDS);
  }

  async deleteByCreator(userId) {
    return await VoyageModel.deleteMany({ createdBy: userId });
  }

  // Saca al usuario de la tripulacion de navegadas ajenas y, si era skipper,
  // el skipper pasa a ser quien registro la navegada
  async removeParticipant(userId) {
    await VoyageModel.updateMany(
      { crewMembers: userId },
      { $pull: { crewMembers: userId } }
    );
    await VoyageModel.updateMany({ skipper: userId }, [
      { $set: { skipper: "$createdBy" } },
    ]);
  }

  async findLatestByBoat(boatId) {
    return await VoyageModel.findOne({ boatId }).sort({ departure: -1 });
  }

  async countByBoat(boatId) {
    return await VoyageModel.countDocuments({ boatId });
  }

  async populate(voyage) {
    return await voyage.populate(POPULATE_FIELDS);
  }

  async delete(id) {
    return await VoyageModel.findByIdAndDelete(id);
  }
}

export default new VoyageDao();
