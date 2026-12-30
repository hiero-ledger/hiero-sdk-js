import Ed25519PublicKey from "../../src/Ed25519PublicKey.js";
import BadKeyError from "../../src/BadKeyError.js";
import * as hex from "../../src/encoding/hex.js";

// The public key from test 1 of RFC 8032, section 7.1.
const publicKeyHex =
    "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
const derPrefixHex = "302a300506032b6570032100";

describe("Ed25519PublicKey", function () {
    describe("fromString()", function () {
        it("parses a raw 32-byte key", function () {
            const key = Ed25519PublicKey.fromString(publicKeyHex);

            expect(hex.encode(key.toBytesRaw())).to.equal(publicKeyHex);
        });

        it("parses a key with the DER header", function () {
            const key = Ed25519PublicKey.fromString(
                derPrefixHex + publicKeyHex,
            );

            expect(hex.encode(key.toBytesRaw())).to.equal(publicKeyHex);
        });

        it("throws a BadKeyError when the DER header is wrong", function () {
            const wrongPrefixHex = "ff" + derPrefixHex.slice(2);

            expect(() =>
                Ed25519PublicKey.fromString(wrongPrefixHex + publicKeyHex),
            ).to.throw(BadKeyError, "invalid DER prefix");
        });

        it("throws a BadKeyError for a key of the wrong length", function () {
            expect(() => Ed25519PublicKey.fromString("abcd")).to.throw(
                BadKeyError,
                "invalid public key length",
            );
        });
    });
});
