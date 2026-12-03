import { Client } from 'ssh2';

// Runs one command on the mail server over SSH. Only called with commands built by lib/mail-admin.ts
// (mailserverCommand: validated mailbox, base64 password) and only when MAILSERVER_SSH_HOST is set.

/**
 * The private key from MAILSERVER_SSH_KEY. A key saved in a one-line field loses its line breaks (or has them as
 * "\n" or spaces), which SSH libraries refuse, so the key is rebuilt: its BEGIN line, its base64 body in lines of 64,
 * its END line.
 */
export function sshKey(): string | null {
  const raw = (process.env.MAILSERVER_SSH_KEY || '').replace(/\\n/g, '\n').trim();
  if (!raw) return null;
  const pem = raw.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
  if (!pem) return raw;
  const body = pem[2].replace(/\s+/g, '');
  return `-----BEGIN ${pem[1]}-----\n${(body.match(/.{1,64}/g) ?? []).join('\n')}\n-----END ${pem[1]}-----\n`;
}

export async function execSSH(host: string, cmd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn.on('ready', () => {
      conn.exec(cmd, (err, stream) => {
        if (err) {
          conn.end();
          return reject(err);
        }
        let out = '';
        // A command that fails on the server (exit code other than 0) is an error, with what it printed as the message.
        stream.on('close', (code: number | null) => {
          conn.end();
          if (code) reject(new Error(out.trim() || `The command failed (exit code ${code}).`));
          else resolve(out);
        }).on('data', (data: any) => {
          out += data;
        }).stderr.on('data', (data: any) => {
          out += data;
        });
      });
    }).on('error', (err) => {
      reject(err);
    }).connect({
      host,
      port: 22,
      username: process.env.MAILSERVER_SSH_USER || 'root',
      // A private key (MAILSERVER_SSH_KEY, e.g. the key Coolify uses for this server) when set: servers that accept
      // keys only refuse every password. Otherwise the password, as before.
      ...(sshKey()
        ? { privateKey: sshKey() ?? undefined }
        : { password: process.env.SSH_PASSWORD || process.env.SMTP_PASSWORD || '' }),
    });
  });
}
