// Utilidades compartidas por backup.mjs y restore.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Transform } from "node:stream";
import dotenv from "dotenv";

// Formato de archivo cifrado: MAGIC | salt(16) | iv(12) | datos | tag(16)
export const MAGIC = Buffer.from("BITACBK1");
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
export const HEADER_LEN = MAGIC.length + SALT_LEN + IV_LEN;

const deriveKey = (passphrase, salt) => crypto.scryptSync(passphrase, salt, 32);

// Argumentos simples: --clave valor y --bandera
export const parseArgs = (argv) => {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[key] = true;
      else {
        args[key] = next;
        i++;
      }
    } else args._.push(arg);
  }
  return args;
};

// MONGO_URI y BACKUP_PASSPHRASE: de --uri / --env-file o del entorno
export const loadSettings = (args) => {
  if (args["env-file"]) {
    const result = dotenv.config({ path: args["env-file"] });
    if (result.error) throw new Error(`No se pudo leer ${args["env-file"]}`);
  }
  return {
    uri: args.uri || process.env.MONGO_URI,
    passphrase: process.env.BACKUP_PASSPHRASE || "",
  };
};

// Para mostrar a que base se conecta sin exponer usuario ni contraseña
export const describeUri = (uri) => {
  try {
    const url = new URL(uri);
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return "(URI no válida)";
  }
};

export const createEncryptStream = (passphrase, onHeader) => {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
  let headerSent = false;
  return new Transform({
    transform(chunk, _enc, done) {
      if (!headerSent) {
        this.push(Buffer.concat([MAGIC, salt, iv]));
        headerSent = true;
        onHeader?.();
      }
      done(null, cipher.update(chunk));
    },
    flush(done) {
      if (!headerSent) this.push(Buffer.concat([MAGIC, salt, iv]));
      this.push(cipher.final());
      this.push(cipher.getAuthTag());
      done();
    },
  });
};

// Abre un archivo cifrado: devuelve el stream de datos descifrados
export const openDecryptStream = (file, passphrase) => {
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, "r");
  const header = Buffer.alloc(HEADER_LEN);
  fs.readSync(fd, header, 0, HEADER_LEN, 0);
  const tag = Buffer.alloc(TAG_LEN);
  fs.readSync(fd, tag, 0, TAG_LEN, size - TAG_LEN);
  fs.closeSync(fd);

  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error(`${path.basename(file)} no es un backup cifrado de BitacorApp`);
  }
  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
  const iv = header.subarray(MAGIC.length + SALT_LEN);
  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  const source = fs.createReadStream(file, { start: HEADER_LEN, end: size - TAG_LEN - 1 });
  return { source, decipher };
};

export const timestamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
