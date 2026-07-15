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
const auth = admin.auth();

async function runAudit() {
    console.log("=== CROSS-PLATFORM LIVE DATA AUDIT ===");
    
    try {
        // 1. Fetch Users from Auth
        const listUsersResult = await auth.listUsers(10);
        console.log("\n[AUTH USERS]");
        listUsersResult.users.forEach(userRecord => {
            console.log(`- UID: ${userRecord.uid}, Email: ${userRecord.email}, Provider: ${userRecord.providerData.map(p=>p.providerId).join(', ')}`);
        });

        // 2. Fetch Users from Firestore
        const usersSnapshot = await db.collection('users').get();
        console.log("\n[FIRESTORE 'users' COLLECTION]");
        usersSnapshot.forEach(doc => {
            console.log(`- Doc ID: ${doc.id} =>`, doc.data());
        });

        // 3. Fetch Scan History
        const scansSnapshot = await db.collection('scan_history').get();
        console.log(`\n[FIRESTORE 'scan_history' COLLECTION] (Total: ${scansSnapshot.size})`);
        scansSnapshot.forEach(doc => {
            console.log(`- Doc ID: ${doc.id} =>`, doc.data());
        });

        // 4. Fetch Counterfeit Reports
        const reportsSnapshot = await db.collection('counterfeit_reports').get();
        console.log(`\n[FIRESTORE 'counterfeit_reports' COLLECTION] (Total: ${reportsSnapshot.size})`);
        reportsSnapshot.forEach(doc => {
            console.log(`- Doc ID: ${doc.id} =>`, doc.data());
        });

    } catch (error) {
        console.error("Audit failed:", error);
    }
}

runAudit();
