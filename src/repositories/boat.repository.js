import boatDao from "../models/DAO/boat.dao.js";

class BoatRepository {
  async createBoat(boatData) {
    return await boatDao.createBoat(boatData);
  }

  async getBoatById(id) {
    return await boatDao.findById(id);
  }

  async getBoatsByUser(userId) {
    return await boatDao.findByUserId(userId);
  }
}

export default new BoatRepository();
