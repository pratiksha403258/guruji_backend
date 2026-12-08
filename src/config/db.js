import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.MONGO_URI, {
       serverSelectionTimeoutMS: 10000
       });
    console.log(
      `MongoDB connected: ${mongoose.connection.name}`
    );
    await mongoose.syncIndexes();
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  }

  mongoose.connection.on(
    'disconnected', () => console.warn(
      'MongoDB disconnected'
    ));
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
