import { Client } from 'ssh2';

// Runs one command on the mail server over SSH. Only called with commands built by lib/mail-admin.ts
// (mailserverCommand: validated mailbox, base64 password) and only when MAILSERVER_SSH_HOST is set.

/** The private key from MAILSERVER_SSH_KEY (a key pasted on one line with "\n" for its line breaks also works). */
function sshKey(): string | null {
  const raw = (process.env.MAILSERVER_SSH_KEY || '').trim();
  if (!raw) return null;
  return raw.includes('\n') ? raw : raw.replace(/\\n/g, '\n');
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
