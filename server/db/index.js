/**
 * server/db/index.js
 * Responsável pela ligação do servidor à base de dados Firebase (Cloud Firestore)
 * através do Firebase Admin SDK, usando a chave privada local (serviceAccountKey.json).
 */
const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

// Inicializa a app do Firebase Admin (apenas uma vez) e devolve a instância do Firestore
function initFirebase() {
    if (admin.apps.length > 0) {
        return admin.firestore();
    }

    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

    if (serviceAccountPath) {
        const resolvedPath = path.resolve(__dirname, '..', serviceAccountPath);
        const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            projectId: process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id,
        });
    } else {
        admin.initializeApp({
            credential: admin.credential.applicationDefault(),
            projectId: process.env.FIREBASE_PROJECT_ID,
        });
    }

    return admin.firestore();
}

const db = initFirebase();

// Efetua uma leitura leve para validar a ligação ao Firestore no arranque e no healthcheck
async function initDatabase() {
    await db.collection('registrations').limit(1).get();
}

module.exports = {
    admin,
    db,
    initDatabase,
};