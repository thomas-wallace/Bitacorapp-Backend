import userDao from "../models/DAO/user.dao.js";

class UserRepository {
  async createUser(userData) {
    return await userDao.save(userData);
  }

  async getUserById(userData) {
    return await userDao.findById(userData);
  }

  async getPublicUserById(id) {
    return await userDao.findPublicById(id);
  }

  async getUserByEmail(email) {
    return await userDao.findOne({ email });
  }

  // Cuentas viejas pueden tener el email guardado con mayusculas
  async getUserByEmailInsensitive(email) {
    return (
      (await userDao.findOne({ email })) ||
      (await userDao.findOneByEmailInsensitive(email))
    );
  }

  async getUserByResetHash(resetPasswordHash) {
    return await userDao.findOne({ resetPasswordHash });
  }

  async getUserByPhone(phone) {
    return await userDao.findOne({ phone });
  }

  async getUserByUserName(userName) {
    return await userDao.findOne({ userName });
  }

  async searchUsersByUsername(userName) {
    return await userDao.searchUsersByUserName({ userName });
  }

  async saveUser(user) {
    return await userDao.saveDocument(user);
  }

  async deleteUser(id) {
    return await userDao.deleteById(id);
  }
}

export default new UserRepository();
