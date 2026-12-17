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

  // Navegadas que registro el usuario: las compartidas con otros usuarios
  // registrados pasan al skipper o al primer tripulante; las que no tienen a
  // nadie mas (o solo invitados sin cuenta) se eliminan.
  async transferOrDeleteCreated(userId) {
    const uid = String(userId);
    const voyages = await VoyageModel.find(
      { createdBy: userId },
      { skipper: 1, crewMembers: 1 }
    ).lean();

    const ops = voyages.map((voyage) => {
      const others = [voyage.skipper, ...(voyage.crewMembers || [])].filter(
        (id) => id && String(id) !== uid
      );
      if (others.length === 0) {
        return { deleteOne: { filter: { _id: voyage._id } } };
      }
      return {
        updateOne: {
          filter: { _id: voyage._id },
          update: { $set: { createdBy: others[0] } },
        },
      };
    });

    if (ops.length > 0) await VoyageModel.bulkWrite(ops, { ordered: true });
    const deleted = ops.filter((op) => op.deleteOne).length;
    return { kept: ops.length - deleted, deleted };
  }

  // Saca al usuario de la tripulacion de las navegadas que quedan. Si era el
  // skipper, el campo queda vacio ("cuenta eliminada"): no se le atribuyen
  // esas millas como skipper a otra persona.
  async removeParticipant(userId) {
    await VoyageModel.updateMany(
      { crewMembers: userId },
      { $pull: { crewMembers: userId } }
    );
    await VoyageModel.updateMany({ skipper: userId }, { $unset: { skipper: "" } });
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
