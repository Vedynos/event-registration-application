/**
 * server/scripts/hash-password.js
 * Script de linha de comandos (npm run hash-password -- "password") que gera
 * a linha ORGANISER_PASSWORD_HASH=scrypt$... pronta a colocar no ficheiro .env.
 */
const { hashPassword } = require('../auth/password');

const plainPassword = process.argv.slice(2).join(' ');

if (!plainPassword) {
    console.error('Uso: node scripts/hash-password.js "A_TUA_PASSWORD"');
    process.exit(1);
}

const hash = hashPassword(plainPassword);
console.log(`ORGANISER_PASSWORD_HASH=${hash}`);
