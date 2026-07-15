require('dotenv').config();
const admin = require('firebase-admin');

// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        })
    });
}

const db = admin.firestore();

async function migrateScanHistory() {
    console.log("Starting scan_history migration...");
    const scansSnapshot = await db.collection('scan_history').get();
    let migratedCount = 0;

    const batchArray = [];
    let currentBatch = db.batch();
    let batchSize = 0;

    scansSnapshot.forEach(doc => {
        const data = doc.data();
        let needsUpdate = false;
        const updates = {};

        if (data.status && !data.resultStatus) {
            updates.resultStatus = data.status;
            needsUpdate = true;
        }
        
        if (data.confidence !== undefined && data.confidenceScore === undefined) {
            updates.confidenceScore = data.confidence;
            needsUpdate = true;
        }

        if (data.timestamp && !data.createdAt) {
            updates.createdAt = data.timestamp;
            needsUpdate = true;
        }

        if (needsUpdate) {
            console.log(`Migrating doc ${doc.id}:`, updates);
            currentBatch.update(doc.ref, updates);
            batchSize++;
            migratedCount++;

            if (batchSize === 400) {
                batchArray.push(currentBatch);
                currentBatch = db.batch();
                batchSize = 0;
            }
        }
    });

    if (batchSize > 0) {
        batchArray.push(currentBatch);
    }

    for (let batch of batchArray) {
        await batch.commit();
    }

    console.log(`Migration complete. Migrated ${migratedCount} documents.`);
}

migrateScanHistory().catch(console.error);
