import Ed25519PrivateKey from "../../src/Ed25519PrivateKey.js";
import BadKeyError from "../../src/BadKeyError.js";
import * as hex from "../../src/encoding/hex.js";

// Test 1 from RFC 8032, section 7.1: a private key seed and its public key.
const seedHex =
    "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60";
const publicKeyHex =
    "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
const derPrefixHex = "302e020100300506032b657004220420";

/**
 * @param {Ed25519PrivateKey} key
 * @returns {string}
 */
function publicKeyOf(key) {
    return hex.encode(key.publicKey.toBytesRaw());
}

describe("Ed25519PrivateKey", function () {
    describe("generateAsync()", function () {
        it("generates a different 32-byte key each time", async function () {
            const first = await Ed25519PrivateKey.generateAsync();
            const second = await Ed25519PrivateKey.generateAsync();

            expect(first.toBytesRaw()).to.have.length(32);
            expect(hex.encode(first.toBytesRaw())).to.not.equal(
                hex.encode(second.toBytesRaw()),
            );
        });
    });

    describe("fromString()", function () {
        it("parses a raw 32-byte key", function () {
            const key = Ed25519PrivateKey.fromString(seedHex);

            expect(publicKeyOf(key)).to.equal(publicKeyHex);
        });

        it("parses a 64-byte key made of the seed and the public key", function () {
            const key = Ed25519PrivateKey.fromString(seedHex + publicKeyHex);

            expect(publicKeyOf(key)).to.equal(publicKeyHex);
        });

        it("parses a key with the DER header", function () {
            const key = Ed25519PrivateKey.fromString(derPrefixHex + seedHex);

            expect(publicKeyOf(key)).to.equal(publicKeyHex);
        });

        it("throws a BadKeyError for a key of the wrong length", function () {
            expect(() => Ed25519PrivateKey.fromString("abcd")).to.throw(
                BadKeyError,
            );
        });
    });

    describe("fromStringDer()", function () {
        it("parses a key with the DER header", function () {
            const key = Ed25519PrivateKey.fromStringDer(derPrefixHex + seedHex);

            expect(publicKeyOf(key)).to.equal(publicKeyHex);
        });

        it("throws a BadKeyError when the DER header is wrong", function () {
            const wrongPrefixHex = "ff" + derPrefixHex.slice(2);

            expect(() =>
                Ed25519PrivateKey.fromStringDer(wrongPrefixHex + seedHex),
            ).to.throw(BadKeyError, "invalid DER prefix");
        });
    });

    describe("fromStringRaw()", function () {
        it("parses a raw 32-byte key", function () {
            const key = Ed25519PrivateKey.fromStringRaw(seedHex);

            expect(publicKeyOf(key)).to.equal(publicKeyHex);
        });

        it("throws a BadKeyError for a key with the DER header", function () {
            expect(() =>
                Ed25519PrivateKey.fromStringRaw(derPrefixHex + seedHex),
            ).to.throw(BadKeyError, "expected a 32- or 64-byte");
        });
    });
});
