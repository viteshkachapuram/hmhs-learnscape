import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_FILE = path.join(__dirname, 'data', 'admin-auth.json');

export function hashPasskey(passkey) {
  const nonce = crypto.randomBytes(16);
  const params = {
    parallelism: 1,
    passes: 3,
    memory: 65536,
    tagLength: 32
  };
  const hash = crypto.argon2Sync('argon2id', {
    message: passkey,
    nonce,
    ...params
  });
  return {
    algorithm: 'argon2id',
    salt: nonce.toString('hex'),
    hash: hash.toString('hex'),
    params,
    updatedAt: new Date().toISOString()
  };
}

function saveHash(passkey) {
  if (!passkey || passkey.length < 8) {
    console.error('Passkey must be at least 8 characters.');
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  const record = hashPasskey(passkey);
  fs.writeFileSync(AUTH_FILE, JSON.stringify(record, null, 2), 'utf8');
  console.log('Admin passkey hashed with Argon2id and saved to app/data/admin-auth.json.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.NEW_ADMIN_PASSKEY) {
    saveHash(process.env.NEW_ADMIN_PASSKEY);
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question('Enter new admin passkey (min 8 chars): ', (answer) => {
      rl.close();
      saveHash(answer.trim());
    });
  }
}
