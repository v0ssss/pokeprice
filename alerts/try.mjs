// Tries the real settings without emailing anyone: it counts who the database would hand over, changes nothing there, and sends one
// test email to an address Resend keeps for testing. Prints no names or addresses, because these logs are public.
import {randomUUID} from 'node:crypto';
import {connect} from './send.mjs';
import {render} from './email.mjs';

const {db, mail, ...about} = connect(process.env);
const people = await db.work().then(list => list.length, e => e.said || e.name);
console.log('Database:', typeof people === 'number' ? `answers, ${people} on its first page` : people);
const sent = await mail({to: 'delivered@resend.dev', id: randomUUID(), ...render({kind: 'test', detail: {}}, {...about, token: randomUUID()})});
console.log('Email service:', sent);
if (typeof people !== 'number' || sent !== 'sent') process.exitCode = 1;
