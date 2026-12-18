import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  first_name: {
    type: String,
    required: true,
  },
  last_name: {
    type: String,
    required: true,
  },
  userName: {
    type: String,
    required: true,
    unique: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  phone: {
    type: String,
    required: true,
    unique: true,
  },
  birth: {
    type: Date,
    required: true,
  },
  nacionality: {
    type: String,
    required: false,
  },
  password: {
    type: String,
    required: true,
  },
  role: {
    type: String,
    required: true,
    enum: ["master", "admin", "user"],
    default: "user",
  },
  fact: {
    type: String,
    required: false,
    maxlength: 600,
    trim: true,
  },
  // Aceptacion de Terminos y Politica de privacidad (cuando y que version)
  termsAcceptedAt: {
    type: Date,
  },
  termsVersion: {
    type: String,
  },
  // Recuperacion de contraseña: se guarda solo el hash SHA-256 del token
  // enviado por email (nunca el token) y su vencimiento. Uso unico.
  resetPasswordHash: {
    type: String,
    index: { sparse: true },
  },
  resetPasswordExpires: {
    type: Date,
  },
});

const UserModel = mongoose.model("users", userSchema);

export default UserModel;
