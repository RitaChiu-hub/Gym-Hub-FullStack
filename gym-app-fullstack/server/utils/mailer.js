const nodemailer = require("nodemailer");

let transporterPromise = null;

// Uses the SMTP settings in .env when they exist (real email in production).
// Otherwise creates a free Ethereal test inbox: nothing is delivered,
// and each email can be viewed at the preview URL printed in the terminal.
function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = (async () => {
      if (process.env.SMTP_HOST) {
        return nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT) || 587,
          secure: Number(process.env.SMTP_PORT) === 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
      }

      const testAccount = await nodemailer.createTestAccount();
      console.log(" Using an Ethereal test inbox:", testAccount.user);
      return nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
    })();
  }
  return transporterPromise;
}

/* ── Send one email ── */
async function sendMail({ to, subject, text, html }) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || '"IronPeak Gym" <no-reply@ironpeak.dev>',
    to,
    subject,
    text,
    html,
  });

  // Only Ethereal returns a preview link; real SMTP returns nothing here
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log("Preview the email at:", preview);

  return info;
}

module.exports = { sendMail };