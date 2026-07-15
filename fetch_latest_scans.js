require('dotenv').config();
const admin = require('firebase-admin');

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

async function checkLatestScans() {
    console.log("Fetching the 5 most recent scans across all users...");
    const scansSnapshot = await db.collection('scan_history')
        // We will just order by createdAt descending. Wait, if some have timestamp instead of createdAt, they might not show up if we order by createdAt!
        // Let's just fetch all and sort in memory to be safe against missing fields.
        .get();

    let allDocs = [];
    scansSnapshot.forEach(doc => {
        let data = doc.data();
        data.id = doc.id;
        allDocs.push(data);
    });

    // Sort by createdAt or timestamp
    allDocs.sort((a, b) => {
        let timeA = a.createdAt ? a.createdAt.toMillis() : (a.timestamp ? a.timestamp.toMillis() : 0);
        let timeB = b.createdAt ? b.createdAt.toMillis() : (b.timestamp ? b.timestamp.toMillis() : 0);
        return timeB - timeA; // Descending
    });

    console.log("Top 5 recent scans:");
    allDocs.slice(0, 5).forEach((data, i) => {
        console.log(`\n--- Scan ${i + 1} ---`);
        console.log(JSON.stringify(data, null, 2));
    });
}

checkLatestScans().catch(console.error);
