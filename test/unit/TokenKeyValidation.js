import { TokenKeyValidation } from "../../src/index.js";

describe("TokenKeyValidation", function () {
    it("toString() names both strategies", function () {
        expect(TokenKeyValidation.FullValidation.toString()).to.equal(
            "FULL_VALIDATION",
        );
        expect(TokenKeyValidation.NoValidation.toString()).to.equal(
            "NO_VALIDATION",
        );
    });

    it("toString() shows the code of a strategy it does not know", function () {
        expect(new TokenKeyValidation(7).toString()).to.equal("UNKNOWN (7)");
    });

    it("valueOf() returns the protobuf code", function () {
        expect(TokenKeyValidation.FullValidation.valueOf()).to.equal(0);
        expect(TokenKeyValidation.NoValidation.valueOf()).to.equal(1);
    });

    it("_fromCode() returns the strategy for a code", function () {
        expect(TokenKeyValidation._fromCode(0)).to.equal(
            TokenKeyValidation.FullValidation,
        );
        expect(TokenKeyValidation._fromCode(1)).to.equal(
            TokenKeyValidation.NoValidation,
        );
    });

    it("_fromCode() throws for a code it does not know", function () {
        expect(() => TokenKeyValidation._fromCode(2)).to.throw(
            "(BUG) TokenKeyValidation.fromCode() does not handle code: 2",
        );
    });

    it("a strategy cannot be changed", function () {
        expect(Object.isFrozen(TokenKeyValidation.FullValidation)).to.be.true;
    });
});
