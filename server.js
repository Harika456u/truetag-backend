require('dotenv').config();
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
        })
    });
}

const db = admin.firestore();

// Nodemailer transport
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// Rate limiting for OTP requests
const otpLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: 3, // Limit each IP to 3 OTP requests per window
    message: { error: 'Too many requests, please try again later.' }
});

// Helper to hash OTP
const hashOtp = (otp) => {
    return crypto.createHash('sha256').update(otp).digest('hex');
};

// Generate 6 digit OTP
const generateOtp = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// 1. Send Email OTP Endpoint
app.post('/auth/send-email-otp', otpLimiter, async (req, res) => {
    const { email } = req.body;
    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    try {
        // Only allow OTPs for existing, registered users
        try {
            await admin.auth().getUserByEmail(email);
        } catch (error) {
            if (error.code === 'auth/user-not-found') {
                return res.status(400).json({ error: 'Email not found. Please sign up first.' });
            }
            throw error;
        }

        const otp = generateOtp();
        const otpHash = hashOtp(otp);
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        // Save OTP hash in Firestore
        await db.collection('otp_requests').doc(email).set({
            email,
            otpHash,
            expiresAt,
            verified: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // Print OTP to the console so the user can see it without needing the email!
        console.log(`\n================================`);
        console.log(`🔑 OTP for ${email}: ${otp}`);
        console.log(`================================\n`);

        try {
            // Send Email
            const mailOptions = {
                from: `"TrueTag Auth" <${process.env.SMTP_USER}>`,
                to: email,
                subject: 'Your TrueTag Verification OTP',
                text: `Your TrueTag verification OTP is ${otp}. It expires in 5 minutes. Please do not share this code with anyone.`,
                html: `
                    <div style="font-family: Arial, sans-serif; padding: 20px;">
                        <h2>TrueTag Verification</h2>
                        <p>Your verification OTP is: <strong style="font-size: 24px;">${otp}</strong></p>
                        <p>It expires in 5 minutes. Please do not share this code with anyone.</p>
                    </div>
                `
            };
            await transporter.sendMail(mailOptions);
        } catch (mailError) {
            console.log('⚠️ Could not send email (missing SMTP password), but OTP was generated and printed to console!');
        }

        res.json({ message: 'OTP generated successfully (Check server console!)' });
    } catch (error) {
        console.error('Error in send-email-otp:', error.message);
        res.status(500).json({ error: 'Failed to process OTP request' });
    }
});

// 2. Verify Email OTP Endpoint
app.post('/auth/verify-email-otp', async (req, res) => {
    const { email, otp } = req.body;
    if (!email || !otp) {
        return res.status(400).json({ error: 'Email and OTP are required' });
    }

    try {
        // Fetch OTP request from Firestore
        const docRef = db.collection('otp_requests').doc(email);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(400).json({ error: 'No OTP request found for this email' });
        }

        const data = doc.data();

        // Check if expired
        if (data.expiresAt.toDate() < new Date()) {
            return res.status(400).json({ error: 'OTP has expired' });
        }

        // Check if already verified
        if (data.verified) {
            return res.status(400).json({ error: 'OTP already verified' });
        }

        // Verify Hash
        const currentHash = hashOtp(otp);
        if (currentHash !== data.otpHash) {
            return res.status(400).json({ error: 'Invalid OTP' });
        }

        // Mark as verified
        await docRef.update({ verified: true });

        // Get or Create User in Firebase
        let userRecord;
        try {
            userRecord = await admin.auth().getUserByEmail(email);
        } catch (error) {
            if (error.code === 'auth/user-not-found') {
                // Create new user
                userRecord = await admin.auth().createUser({
                    email: email,
                    emailVerified: true
                });
                
                // Store in our users collection
                await db.collection('users').doc(userRecord.uid).set({
                    uid: userRecord.uid,
                    email: email,
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                    lastLogin: admin.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
            } else {
                throw error;
            }
        }

        // Update lastLogin
        await db.collection('users').doc(userRecord.uid).update({
            lastLogin: admin.firestore.FieldValue.serverTimestamp()
        });

        // Generate Custom Token
        const customToken = await admin.auth().createCustomToken(userRecord.uid);

        res.json({ token: customToken });

    } catch (error) {
        console.error('Error verifying OTP:', error);
        res.status(500).json({ error: 'Failed to verify OTP' });
    }
});

// 3. Link Email Endpoint
app.post('/auth/link-email', async (req, res) => {
    const { uid, email, otp } = req.body;
    if (!uid || !email || !otp) {
        return res.status(400).json({ error: 'UID, email and OTP are required' });
    }

    try {
        const docRef = db.collection('otp_requests').doc(email);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(400).json({ error: 'No OTP request found' });
        }

        const data = doc.data();

        if (data.expiresAt.toDate() < new Date()) {
            return res.status(400).json({ error: 'OTP has expired' });
        }

        if (data.verified) {
            return res.status(400).json({ error: 'OTP already verified' });
        }

        const currentHash = hashOtp(otp);
        if (currentHash !== data.otpHash) {
            return res.status(400).json({ error: 'Invalid OTP' });
        }

        await docRef.update({ verified: true });

        // Update Firebase Auth User
        await admin.auth().updateUser(uid, {
            email: email,
            emailVerified: true
        });

        // Update Firestore User
        await db.collection('users').doc(uid).update({
            email: email
        });

        res.json({ message: 'Email linked successfully' });
    } catch (error) {
        console.error('Error linking email:', error);
        res.status(500).json({ error: error.message || 'Failed to link email' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`TrueTag Auth server running on http://0.0.0.0:${PORT}`);
});
