// Backup logico de la base: una copia por coleccion (EJSON, una linea por
// documento, comprimida con gzip y opcionalmente cifrada) y un manifest.json
// con cantidades e indices.
//
// Uso:
//   node scripts/backup.mjs --env-file .env.prod [--out backups]
//   MONGO_URI=... node scripts/backup.mjs
//
// Si BACKUP_PASSPHRASE esta definida (en el entorno o en el --env-file), los
// archivos se cifran con AES-256-GCM. Los backups contienen datos personales
// y hashes de contraseñas: guardarlos cifrados y fuera del repositorio.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import mongoose from "mongoose";
import {
  parseArgs,
  loadSettings,
  describeUri,
  createEncryptStream,
  timestamp,
} from "./backup-lib.mjs";

const { EJSON } = mongoose.mongo.BSON;

const args = parseArgs(process.argv.slice(2));
const { uri, passphrase } = loadSettings(args);
if (!uri) {
  console.error("Falta MONGO_URI (usar --env-file .env.prod, --uri o la variable de entorno)");
  process.exit(1);
}
if (!passphrase) {
  console.warn("Aviso: BACKUP_PASSPHRASE no está definida, el backup NO se cifra.");
}

const client = new mongoose.mongo.MongoClient(uri);
await client.connect();
const db = client.db();
const outDir = path.resolve(args.out || "backups", `${db.databaseName}-${timestamp()}`);
fs.mkdirSync(outDir, { recursive: true });
console.log(`Base: ${describeUri(uri)}`);
console.log(`Destino: ${outDir}`);

const manifest = {
  format: "bitacorapp-backup-v1",
  database: db.databaseName,
  createdAt: new Date().toISOString(),
  encrypted: Boolean(passphrase),
  collections: [],
};

try {
  const collections = (await db.listCollections({ type: "collection" }).toArray())
    .map((c) => c.name)
    .filter((name) => !name.startsWith("system."))
    .sort();

  for (const name of collections) {
    const collection = db.collection(name);
    const fileName = `${name}.jsonl.gz${passphrase ? ".enc" : ""}`;
    let count = 0;

    // Orden por _id para que dos backups de la misma base sean comparables
    const cursor = collection.find({}).sort({ _id: 1 });
    const lines = Readable.from(
      (async function* () {
        for await (const doc of cursor) {
          count++;
          yield EJSON.stringify(doc, { relaxed: false }) + "\n";
        }
      })()
    );
    const stages = [lines, zlib.createGzip()];
    if (passphrase) stages.push(createEncryptStream(passphrase));
    stages.push(fs.createWriteStream(path.join(outDir, fileName)));
    await pipeline(...stages);

    const indexes = (await collection.indexes()).filter((index) => index.name !== "_id_");
    manifest.collections.push({ name, file: fileName, count, indexes });
    console.log(`  ${name}: ${count} documentos`);
  }

  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log("Backup completo.");
} catch (error) {
  console.error("El backup falló:", error.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
