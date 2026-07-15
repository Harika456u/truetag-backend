const { sendNotification, initFirebase } = require('./send_notification');
const admin = require('firebase-admin');

async function triggerDemo() {
  console.log("==========================================");
  console.log("   TRUETAG SMART ALERT DEMO TRIGGER       ");
  console.log("==========================================\n");

  initFirebase();
  const db = admin.firestore();

  // 1. Fetch a recent scan to use as the recall target
  console.log("Looking up a recent user scan to trigger recall on...");
  const scansSnapshot = await db.collection('scan_history')
    .orderBy('timestamp', 'desc')
    .limit(1)
    .get();

  if (scansSnapshot.empty) {
    console.error("❌ No scans found in 'scan_history'. Please scan an item in the app first.");
    process.exit(1);
  }

  const recentScan = scansSnapshot.docs[0].data();
  const productName = recentScan.productName || "Generic Product";
  const deviceToken = recentScan.fcmToken;

  if (!deviceToken) {
    console.error("❌ The most recent scan does not have an associated FCM token.");
    console.error("Please run the app, ensure notifications are permitted, and do a fresh scan.");
    process.exit(1);
  }

  console.log(`✅ Found product: "${productName}"`);
  console.log(`✅ Found user device token.\n`);

  // 2. Prepare Notification
  const title = "⚠️ URGENT RECALL ALERT";
  const body = `The manufacturer has just issued an urgent safety recall for an item in your scan history: ${productName}. Tap for details.`;
  const category = "RECALL";
  
  console.log("Sending Push Notification to user's device...");

  // 3. Send via FCM
  const success = await sendNotification(deviceToken, title, body, category, recentScan.id);

  if (success) {
    console.log("\n🎉 DEMO SUCCESSFUL! The phone should be buzzing right now!");
  } else {
    console.log("\n❌ DEMO FAILED. Check Firebase Admin credentials.");
  }
  
  process.exit(0);
}

triggerDemo();
