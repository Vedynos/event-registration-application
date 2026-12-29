const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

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

async function initDatabase() {
    await db.collection('registrations').limit(1).get();
}

module.exports = {
    admin,
    db,
    initDatabase,
};