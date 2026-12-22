import EvmAddress from "../../src/EvmAddress.js";

describe("EvmAddress", function () {
    const validHex = "0123456789abcdef0123456789abcdef01234567";

    it("parses valid hex strings with 0x, 0X, or no prefix", function () {
        const a = EvmAddress.fromString(validHex);
        const b = EvmAddress.fromString("0x" + validHex);
        const c = EvmAddress.fromString("0X" + validHex);
        expect(a.toString()).to.equal(validHex);
        expect(b.equals(a)).to.be.true;
        expect(c.equals(a)).to.be.true;
    });

    it("validates 20-byte length in fromBytes", function () {
        const valid = EvmAddress.fromBytes(new Uint8Array(20));
        expect(valid.toBytes().length).to.equal(20);
        expect(() => EvmAddress.fromBytes(new Uint8Array(19))).to.throw(
            "Input EVM address bytes must be 20 bytes",
        );
        expect(() => EvmAddress.fromBytes(new Uint8Array(21))).to.throw(
            "Input EVM address bytes must be 20 bytes",
        );
    });
});
