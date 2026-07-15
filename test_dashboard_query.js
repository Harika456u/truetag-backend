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

async function testWebQuery() {
    console.log("Simulating React Web Dashboard query...");
    try {
        const uid = 'MekLSOcsqYTRXD41GUTEsp1FptD2'; // From the latest scan
        const querySnapshot = await db.collection('scan_history')
            .where('userId', '==', uid)
            .orderBy('createdAt', 'desc')
            .get();

        console.log(`Query returned ${querySnapshot.size} documents.`);
        querySnapshot.forEach(doc => {
            console.log(doc.id);
        });
    } catch (error) {
        console.error("Firebase Query Error:", error.message);
    }
}

testWebQuery().catch(console.error);
