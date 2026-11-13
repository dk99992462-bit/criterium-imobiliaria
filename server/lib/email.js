import { config } from '../config.js';

let transporte = null;

export const emailConfigurado = () => Boolean(config.smtp.host);

export async function enviarEmail({ para, assunto, texto, html }) {
  if (!emailConfigurado()) {
    console.log(`\n[e-mail não configurado] Para: ${para}\nAssunto: ${assunto}\n${texto}\n`);
    return false;
  }
  if (!transporte) {
    const nodemailer = (await import('nodemailer')).default;
    transporte = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    });
  }
  try {
    await transporte.sendMail({ from: config.smtp.from, to: para, subject: assunto, text: texto, html });
    return true;
  } catch (e) {
    console.error('[e-mail] falha ao enviar:', e.message);
    return false;
  }
}
