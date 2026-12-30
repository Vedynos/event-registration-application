/**
 * server/auth/password.js
 * Utilitários criptográficos para gerar e verificar hashes de palavras-passe
 * com scrypt (módulo nativo crypto do Node.js), evitando passwords em texto limpo.
 */
const crypto = require('crypto');

const KEY_LENGTH = 64;

// Gera um hash seguro no formato "scrypt$<salt>$<hash>" com salt aleatório de 16 bytes
function hashPassword(plainPassword) {
    if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
        throw new Error('A palavra-passe não pode estar vazia.');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = crypto.scryptSync(plainPassword, salt, KEY_LENGTH).toString('hex');
    return `scrypt$${salt}$${derivedKey}`;
}

// Verifica se uma palavra-passe corresponde a um hash scrypt guardado usando comparação timing-safe
function verifyPassword(plainPassword, storedHash) {
    if (typeof plainPassword !== 'string' || typeof storedHash !== 'string') {
        return false;
    }

    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
        return false;
    }

    const [, salt, originalHex] = parts;
    if (!salt || !originalHex) {
        return false;
    }

    const originalBuffer = Buffer.from(originalHex, 'hex');
    const derivedBuffer = crypto.scryptSync(plainPassword, salt, originalBuffer.length);

    if (originalBuffer.length !== derivedBuffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(originalBuffer, derivedBuffer);
}

// Compara duas strings em tempo constante para mitigar ataques de temporização (timing attacks)
function safeCompareStrings(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') {
        return false;
    }
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) {
        return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
    hashPassword,
    verifyPassword,
    safeCompareStrings,
};
