import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const url = new URL(databaseUrl);
if (url.protocol !== 'mysql:') throw new Error('DATABASE_URL must use mysql://');

const connectionLimit = Number(process.env.DB_CONNECTION_LIMIT ?? 10);
if (!Number.isInteger(connectionLimit) || connectionLimit < 1) {
  throw new Error('DB_CONNECTION_LIMIT must be a positive integer');
}

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    connectionLimit,
    allowPublicKeyRetrieval: true,
  }),
});

let firebaseApp;
let firestore;

try {
  await prisma.$connect();
  const groupChats = await prisma.$queryRaw`SELECT id FROM chats WHERE type = 'group'`;

  if (process.argv.includes('--confirm') && groupChats.length > 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('Firebase credentials are required to delete group-chat Firestore data');
    }

    firebaseApp = initializeApp(
      {
        projectId,
        credential: cert({ projectId, clientEmail, privateKey }),
      },
      'group-chat-data-purge',
    );
    firestore = getFirestore(firebaseApp);

    for (const { id } of groupChats) {
      await firestore.recursiveDelete(firestore.collection('chats').doc(id));
    }
    console.log(`Deleted Firestore data for ${groupChats.length} group chats.`);
  } else if (process.argv.includes('--confirm')) {
    console.log('No group chats found; no Firestore data was deleted.');
  } else {
    console.log(`Found ${groupChats.length} group chats. Nothing deleted; rerun with --confirm to purge Firestore data.`);
  }
} finally {
  try {
    if (firestore) await firestore.terminate();
  } finally {
    try {
      if (firebaseApp) await deleteApp(firebaseApp);
    } finally {
      await prisma.$disconnect();
    }
  }
}
