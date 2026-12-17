// Restaura un backup hecho con scripts/backup.mjs.
//
// Uso:
//   node scripts/restore.mjs backups/<carpeta> --uri mongodb://localhost:27017/bitacorapp_restore
//
// Por seguridad, si la base destino ya tiene datos en alguna de las colecciones
// del backup, no hace nada. Para reemplazarlos hay que pasar --drop y
// --confirm <nombre-de-la-base-destino>.
// Si el backup esta cifrado, BACKUP_PASSPHRASE tiene que estar definida.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import readline from "node:readline";
import mongoose from "mongoose";
import { parseArgs, loadSettings, describeUri, openDecryptStream } from "./backup-lib.mjs";

const { EJSON } = mongoose.mongo.BSON;
const BATCH = 500;

const args = parseArgs(process.argv.slice(2));
const dir = args._[0];
const { uri, passphrase } = loadSettings(args);

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (!dir) fail("Falta la carpeta del backup");
if (!uri) fail("Falta la base destino (--uri o MONGO_URI)");
const manifestPath = path.join(dir, "manifest.json");
if (!fs.existsSync(manifestPath)) fail(`No existe ${manifestPath}`);
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (manifest.format !== "bitacorapp-backup-v1") fail("Formato de backup desconocido");
if (manifest.encrypted && !passphrase) fail("El backup está cifrado: definí BACKUP_PASSPHRASE");

const client = new mongoose.mongo.MongoClient(uri);
await client.connect();
const db = client.db();
console.log(`Backup: ${manifest.database} del ${manifest.createdAt}`);
console.log(`Destino: ${describeUri(uri)}`);

const openLines = (file) => {
  const gunzip = zlib.createGunzip();
  if (manifest.encrypted) {
    const { source, decipher } = openDecryptStream(file, passphrase);
    source.on("error", (e) => gunzip.destroy(e));
    decipher.on("error", (e) => gunzip.destroy(e));
    source.pipe(decipher).pipe(gunzip);
  } else {
    const source = fs.createReadStream(file);
    source.on("error", (e) => gunzip.destroy(e));
    source.pipe(gunzip);
  }
  return readline.createInterface({ input: gunzip, crlfDelay: Infinity });
};

const friendly = (error) =>
  /authenticate data|Unsupported state/i.test(error.message)
    ? "no se pudo descifrar: la frase es incorrecta o el archivo está dañado"
    : error.message;

try {
  // 1) Verificar todos los archivos antes de tocar la base: que se puedan
  //    descifrar (GCM valida la integridad al final), descomprimir y parsear,
  //    y que las cantidades coincidan con el manifest.
  for (const { file, count } of manifest.collections) {
    let lines = 0;
    try {
      for await (const line of openLines(path.join(dir, file))) {
        if (!line) continue;
        EJSON.parse(line, { relaxed: false });
        lines++;
      }
    } catch (error) {
      fail(`Backup inválido en ${file}: ${friendly(error)}. No se modificó la base.`);
    }
    if (lines !== count) {
      fail(`Backup inválido en ${file}: tiene ${lines} documentos y el manifest dice ${count}. No se modificó la base.`);
    }
  }
  console.log("Archivos verificados.");

  // 2) No pisar datos sin confirmacion explicita
  const busy = [];
  for (const { name } of manifest.collections) {
    if ((await db.collection(name).estimatedDocumentCount()) > 0) busy.push(name);
  }
  if (busy.length > 0) {
    if (!args.drop || args.confirm !== db.databaseName) {
      fail(
        `La base destino "${db.databaseName}" ya tiene datos en: ${busy.join(", ")}.\n` +
          `Para reemplazarlos: --drop --confirm ${db.databaseName}`
      );
    }
    for (const name of busy) await db.collection(name).drop();
    console.log(`Colecciones vaciadas: ${busy.join(", ")}`);
  }

  for (const { name, file, count, indexes } of manifest.collections) {
    const collection = db.collection(name);
    let restored = 0;
    let batch = [];
    for await (const line of openLines(path.join(dir, file))) {
      if (!line) continue;
      batch.push(EJSON.parse(line, { relaxed: false }));
      if (batch.length >= BATCH) {
        await collection.insertMany(batch, { ordered: true });
        restored += batch.length;
        batch = [];
      }
    }
    if (batch.length > 0) {
      await collection.insertMany(batch, { ordered: true });
      restored += batch.length;
    }

    for (const index of indexes) {
      const { key, name: indexName, v: _v, ns: _ns, ...options } = index;
      await collection.createIndex(key, { name: indexName, ...options });
    }

    const status = restored === count ? "OK" : `ESPERADOS ${count}`;
    console.log(`  ${name}: ${restored} documentos, ${indexes.length} índices (${status})`);
    if (restored !== count) process.exitCode = 1;
  }
  console.log(process.exitCode ? "Restauración con diferencias." : "Restauración completa.");
} catch (error) {
  console.error("La restauración falló:", friendly(error));
  process.exitCode = 1;
} finally {
  await client.close();
}
