import jwt from "jsonwebtoken";
import configObject from "../config/config.js";

const { JWT_SECRET } = configObject;

export const generateToken = (user) => {
  return jwt.sign(
    {
      _id: user._id,
      userName: user.userName,
      first_name: user.first_name,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: "24h" }
  );
};

export const verifyToken = (token) => {
  return jwt.verify(token, JWT_SECRET);
};
