import { Db, MongoClient } from "mongodb";

let connectionPromise: Promise<MongoClient> | null = null;

export async function connectToDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;

  if (!uri) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!dbName) {
    throw new Error("DB_NAME is not configured");
  }

  if (!connectionPromise) {
    const client = new MongoClient(uri);
    connectionPromise = client.connect().catch((error: unknown) => {
      connectionPromise = null;
      throw error;
    });
  }

  const client = await connectionPromise;
  return client.db(dbName);
}
