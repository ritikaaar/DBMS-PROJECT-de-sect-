import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
dotenv.config();

const uri = process.env.MONGODB_URI;
const client = new MongoClient(uri);

async function run() {
  try {
    await client.connect();
    console.log("Connected successfully to server");
    const admin = client.db().admin();
    console.log(await admin.serverStatus());
  } catch (err) {
    console.error("DEBUG ERROR:");
    console.error(err);
  } finally {
    await client.close();
  }
}
run();
