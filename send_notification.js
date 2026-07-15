const admin = require('firebase-admin');
const path = require('path');

// Initialize Firebase Admin (Only initialize if not already initialized to prevent errors)
function initFirebase() {
  if (!admin.apps.length) {
    try {
      const serviceAccount = require(path.join(__dirname, 'serviceAccountKey.json'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
    } catch (err) {
      console.error('Error: Failed to initialize Firebase Admin.');
      console.error('Make sure serviceAccountKey.json exists in the truetag-backend directory.');
      process.exit(1);
    }
  }
}

/**
 * Sends a push notification and logs it to Firestore.
 * 
 * @param {string} token - FCM Device Token
 * @param {string} title - Notification Title
 * @param {string} body - Notification Body
 * @param {string} category - Category (e.g., RECALL, COUNTERFEIT)
 * @param {string} productId - Optional product ID associated with the alert
 */
async function sendNotification(token, title, body, category = 'GENERAL', productId = null) {
  initFirebase();
  const db = admin.firestore();

  const message = {
    notification: { title, body },
    data: { category, productId: productId || '' },
    token: token
  };

  try {
    const response = await admin.messaging().send(message);
    console.log(`Successfully sent message: ${response}`);

    // Log to Firestore notifications collection
    await db.collection('notifications').add({
      title,
      body,
      category,
      productId,
      recipientToken: token,
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'SENT'
    });
    console.log('Notification logged to Firestore.');
    return true;
  } catch (error) {
    console.error('Error sending message:', error);
    return false;
  }
}

module.exports = { sendNotification, initFirebase };
