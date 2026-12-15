import { secp256k1 } from "@noble/curves/secp256k1.js";
import * as ecdsa from "../../../src/primitive/ecdsa.js";
import { keccak256 } from "../../../src/primitive/keccak.js";
import * as hex from "../../../src/encoding/hex.js";

describe("ecdsa.getRecoveryId()", function () {
    const message = new TextEncoder().encode("hello");
    const signer = ecdsa.fromBytes(
        hex.decode(
            "8776c6b831a1b61ac10dac0304a2843de4716f54b1919bb91a2685d0fe3f3048",
        ),
    );

    it("returns the ID that recovers the signer's public key", function () {
        const signature = ecdsa.sign(signer.privateKey, message);
        const recoveryId = ecdsa.getRecoveryId(
            signer.privateKey,
            signature,
            message,
        );

        const hash = hex.decode(keccak256(`0x${hex.encode(message)}`));
        const recovered = secp256k1.Signature.fromBytes(signature, "compact")
            .addRecoveryBit(recoveryId)
            .recoverPublicKey(hash)
            .toBytes(true);

        expect(recovered).to.deep.equal(signer.publicKey);
    });

    it("throws when another key signed the message", function () {
        const otherKey = hex.decode(
            "4c6c731ed7123a213eaf37dd72f19220b7005d243cfd52d080708ec5fe032b36",
        );
        const signature = ecdsa.sign(otherKey, message);

        expect(() =>
            ecdsa.getRecoveryId(signer.privateKey, signature, message),
        ).to.throw("could not construct a recoverable key");
    });
});
