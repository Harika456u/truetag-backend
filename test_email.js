require('dotenv').config();
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

const mailOptions = {
    from: `"TrueTag Auth Test" <${process.env.SMTP_USER}>`,
    to: process.env.SMTP_USER, // Send to yourself
    subject: 'TrueTag SMTP Test',
    text: 'If you receive this, your SMTP settings are perfectly correct and emails are arriving in your inbox!'
};

transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
        console.error('❌ SMTP Error:', error.message);
    } else {
        console.log('✅ Email sent successfully:', info.response);
    }
});
