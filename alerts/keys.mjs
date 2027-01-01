// Makes the pair of keys phone notifications need. Do it once: with a new pair, everyone has to open the site again before they get any more.
//
//     node alerts/keys.mjs | gh secret set PUSH_PRIVATE_KEY
//
// The private key goes straight to GitHub's secrets without being shown or saved. The public one is printed, and goes in wrangler.jsonc.
import {createECDH} from 'node:crypto';

const pair = createECDH('prime256v1');
pair.generateKeys();
process.stdout.write(pair.getPrivateKey().toString('base64url').padStart(43, 'A'));
console.error(`\nThe public key, for wrangler.jsonc: PUSH_KEY=${pair.getPublicKey().toString('base64url')}`);
