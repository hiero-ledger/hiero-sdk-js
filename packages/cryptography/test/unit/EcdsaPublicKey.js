import EcdsaPublicKey from "../../src/EcdsaPublicKey.js";
import PrivateKey from "../../src/PrivateKey.js";
import BadKeyError from "../../src/BadKeyError.js";
import * as hex from "../../src/encoding/hex.js";
import vectors from "../../../../test/unit/utils/ClprOwnershipVectors.js";

describe("EcdsaPublicKey.toBytesRawUncompressed", function () {
    const vector = vectors.vectors.find(
        (value) => value.signatureScheme === "ECDSA_SECP256K1",
    );

    /** @returns {EcdsaPublicKey} */
    function publicKey() {
        const key = PrivateKey.fromStringECDSA(vector.privateKeyOrSeed);
        return EcdsaPublicKey.fromBytes(key.publicKey.toBytesRaw());
    }

    it("returns the HIP-1535 64-byte x || y without a SEC1 prefix", function () {
        const key = publicKey();
        expect(key.toBytesRawUncompressed).toBeTypeOf("function");

        const bytes = key.toBytesRawUncompressed();
        expect(bytes).toBeInstanceOf(Uint8Array);
        expect(bytes).toHaveLength(64);
        expect(hex.encode(bytes)).toBe(vector.publicKey);
        expect(key.toBytesRaw()).toHaveLength(33);
    });

    it("returns independent bytes without changing the key or EVM address", function () {
        const key = publicKey();
        expect(key.toBytesRawUncompressed).toBeTypeOf("function");
        const address = key.toEthereumAddress();

        key.toBytesRawUncompressed().fill(0);

        expect(hex.encode(key.toBytesRawUncompressed())).toBe(vector.publicKey);
        expect(key.toEthereumAddress()).toBe(address);
    });
});

describe("EcdsaPublicKey", function () {
    const rawHex =
        "02703a9370b0443be6ae7c507b0aec81a55e94e4a863b9655360bd65358caa6588";

    describe("fromString()", function () {
        const uncompressedHex =
            "04703a9370b0443be6ae7c507b0aec81a55e94e4a863b9655360bd65358caa6588" +
            "fa57b627389b4ff9ee0c9f5ad3cfb5e94e439494ee55b46250a042788907a948";

        it.each([
            ["raw 33-byte", rawHex],
            ["legacy DER", "302d300706052b8104000a032200" + rawHex],
            [
                "standard DER",
                "3036301006072a8648ce3d020106052b8104000a032200" + rawHex,
            ],
            [
                "uncompressed DER",
                "3056301006072a8648ce3d020106052b8104000a034200" +
                    uncompressedHex,
            ],
        ])("parses the %s public key", function (_, input) {
            const key = EcdsaPublicKey.fromString(input);

            expect(hex.encode(key.toBytesRaw())).to.equal(rawHex);
        });

        it("throws BadKeyError for an invalid public key", function () {
            expect(() => EcdsaPublicKey.fromString("abcd")).to.throw(
                BadKeyError,
            );
        });
    });

    describe("equals()", function () {
        const key = EcdsaPublicKey.fromString(rawHex);

        it("returns true for two keys with the same bytes", function () {
            expect(key.equals(EcdsaPublicKey.fromString(rawHex))).to.be.true;
        });

        it("returns false for different keys", function () {
            const other = EcdsaPublicKey.fromString(
                "038592559824a68150512e5c23736885208382859ac5aad7a73adc48226fe122b5",
            );

            expect(key.equals(other)).to.be.false;
        });
    });
});
