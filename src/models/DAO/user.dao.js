import UserModel from "../users.model.js";

class UserDao {
  async findById(id) {
    return await UserModel.findById(id);
  }

  async findOne(query) {
    return await UserModel.findOne(query);
  }

  async findOneByEmailInsensitive(email) {
    const escaped = String(email).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return await UserModel.findOne({ email: new RegExp(`^${escaped}$`, "i") });
  }

  async saveDocument(user) {
    return await user.save();
  }

  async deleteById(id) {
    return await UserModel.findByIdAndDelete(id);
  }

  async save(userData) {
    const user = new UserModel(userData);
    return await user.save();
  }

  // Solo campos publicos: nunca password, email, telefono ni fecha de nacimiento
  async findPublicById(id) {
    return await UserModel.findById(id).select(
      "userName first_name last_name fact"
    );
  }

  async searchUsersByUserName(userData) {
    // Se escapan los caracteres especiales para evitar inyeccion de regex
    const escaped = String(userData.userName || "").replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );
    const searchRegex = new RegExp(escaped, "i");
    const users = await UserModel.find({
      userName: searchRegex,
    })
      .select("userName first_name last_name")
      .limit(10);

    return users;
  }
}

export default new UserDao();
