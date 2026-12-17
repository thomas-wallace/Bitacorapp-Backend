import voyageDao from "../models/DAO/voyage.dao.js";

class VoyageRepository {
  async createVoyage(voyageData) {
    const voyage = await voyageDao.create(voyageData);
    return await voyageDao.populate(voyage);
  }

  async findById(id) {
    return await voyageDao.findById(id);
  }

  async findByIdPopulated(id) {
    return await voyageDao.findByIdPopulated(id);
  }

  async findByUserId(userId) {
    return await voyageDao.findByUserId(userId);
  }

  async countByBoat(boatId) {
    return await voyageDao.countByBoat(boatId);
  }

  async save(voyage) {
    await voyage.save();
    return await voyageDao.populate(voyage);
  }

  async delete(id) {
    return await voyageDao.delete(id);
  }
}

export default new VoyageRepository();
