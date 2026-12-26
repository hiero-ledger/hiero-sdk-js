import BigNumber from "bignumber.js";
import Long from "long";
import * as EntityIdHelper from "../../src/EntityIdHelper.js";
import { longFromOtherCopy } from "./utils/foreignLong.js";
import LedgerId from "../../src/LedgerId.js";
import { AccountId, ContractId, TokenId, TopicId } from "../../src/index.js";

describe("EntityIdHelper", function () {
    describe("fromString() range", function () {
        const MAX = "9223372036854775807";

        it("should parse the largest signed 64-bit number", function () {
            const id = EntityIdHelper.fromString(`${MAX}.${MAX}.${MAX}`);

            expect(id.shard.toString()).to.equal(MAX);
            expect(id.realm.toString()).to.equal(MAX);
            expect(id.num.toString()).to.equal(MAX);
        });

        it("should ignore leading zeros", function () {
            const id = EntityIdHelper.fromString(`00.01.000${MAX}`);

            expect(id.shard.toString()).to.equal("0");
            expect(id.realm.toString()).to.equal("1");
            expect(id.num.toString()).to.equal(MAX);
        });

        // Long.fromString() reads these as -2^63, 0 and 1.
        for (const num of [
            "9223372036854775808",
            "18446744073709551616",
            "18446744073709551617",
        ]) {
            for (const text of [`0.0.${num}`, `0.${num}.5`, `${num}.0.5`]) {
                it(`should reject ${text}`, function () {
                    for (const type of [ContractId, TokenId, TopicId]) {
                        expect(() => type.fromString(text)).to.throw(
                            `failed to parse entity id: ${text}`,
                        );
                    }
                });
            }

            it(`should reject ${num} as shard or realm of an account ID`, function () {
                for (const text of [`0.${num}.5`, `${num}.0.5`]) {
                    expect(() => AccountId.fromString(text)).to.throw(
                        `failed to parse entity id: ${text}`,
                    );
                }
            });
        }
    });

    it("should return hex encoded solidity address using toSolidityAddress", function () {
        let address = EntityIdHelper.toSolidityAddress([
            new Long(1),
            new Long(1),
            new Long(1),
        ]);
        const addressExpected = "0000000100000000000000010000000000000001";
        expect(address).to.eql(addressExpected);

        address = EntityIdHelper.toSolidityAddress([1, 1, 1]);
        expect(address).to.eql(addressExpected);

        address = EntityIdHelper.toSolidityAddress([
            new BigNumber(1),
            new BigNumber(1),
            new BigNumber(1),
        ]);
        expect(address).to.eql(addressExpected);

        address = EntityIdHelper.toSolidityAddress(["1", "1", "1"]);
        expect(address).to.eql(addressExpected);
    });

    it("should prove to|fromSolidityAddress are reversible", function () {
        const arrayLong = [new Long(11), new Long(12), new Long(13)];

        const address = EntityIdHelper.fromSolidityAddress(
            EntityIdHelper.toSolidityAddress(arrayLong),
        );

        expect(address).to.eql(arrayLong);
    });

    it("should deserialise ed25519 alias to public key", function () {
        const alias = "CIQBOMQE74WV37E4XU7GJAJJUP727KUVABF7KY2QF5IC5JIEPZUFK3I";
        const publicKey =
            "173204ff2d5dfc9cbd3e648129a3ffafaa95004bf563502f502ea5047e68556d";
        const result = EntityIdHelper.aliasToPublicKey(alias);
        expect(result.toStringRaw()).to.eql(publicKey);
    });

    it("should deserialise ecdsa alias to public key", function () {
        const alias =
            "HIQQHWKEWBU4IMVRHQKA7ZWXRB5MTVOE3VVIZH75H7ASQSIKXUEDCEGU";
        const publicKey =
            "03d944b069c432b13c140fe6d7887ac9d5c4dd6a8c9ffd3fc128490abd083110d4";
        const result = EntityIdHelper.aliasToPublicKey(alias);
        expect(result.toStringRaw()).to.eql(publicKey);
    });

    it("should error on hollow account alias to public key", function () {
        const alias = "ADYQKZW5EGPUZ63YPBMLTEE2I2ATDXAL";
        let errorThrown = false;
        try {
            EntityIdHelper.aliasToPublicKey(alias);
        } catch (_) {
            errorThrown = true;
        }

        expect(errorThrown).to.be.true;
    });

    it("should deserialise alias to evm address", function () {
        const alias = "ADYQKZW5EGPUZ63YPBMLTEE2I2ATDXAL";
        const evmAddress = "0x00f10566dd219f4cfb787858b9909a468131dc0b";
        const result = EntityIdHelper.aliasToEvmAddress(alias);
        expect(result).to.eql(evmAddress);
    });

    it("should error on key alias to evm address", function () {
        // An ed25519 key alias is not a hollow-account EVM address, so
        // aliasToEvmAddress must reject it instead of returning the raw
        // protobuf-encoded key bytes as if they were an address.
        const alias = "CIQBOMQE74WV37E4XU7GJAJJUP727KUVABF7KY2QF5IC5JIEPZUFK3I";
        let errorThrown = false;
        try {
            EntityIdHelper.aliasToEvmAddress(alias);
        } catch (_) {
            errorThrown = true;
        }

        expect(errorThrown).to.be.true;
    });

    it("should error on ECDSA key alias to evm address", function () {
        const alias =
            "HIQQHWKEWBU4IMVRHQKA7ZWXRB5MTVOE3VVIZH75H7ASQSIKXUEDCEGU";

        expect(() => EntityIdHelper.aliasToEvmAddress(alias)).to.throw(
            "Please use aliasToPublicKey!",
        );
    });

    it("should round-trip evm address through alias", function () {
        // These 20 bytes also decode as a protobuf Key, so only the
        // length tells them apart from a key alias.
        const evmAddress = "0xe5fca0cf0bdfbb9754f5d5699421538e703b484a";
        const alias = EntityIdHelper.publicKeyToAlias(evmAddress);

        expect(EntityIdHelper.aliasToEvmAddress(alias)).to.eql(evmAddress);
    });

    it("should serialize ed25519 public key to alias", function () {
        const alias = "CIQBOMQE74WV37E4XU7GJAJJUP727KUVABF7KY2QF5IC5JIEPZUFK3I";
        const publicKey =
            "173204ff2d5dfc9cbd3e648129a3ffafaa95004bf563502f502ea5047e68556d";
        const result = EntityIdHelper.publicKeyToAlias(publicKey);
        expect(result).to.eql(alias);
    });

    it("should serialize ecdsa public key to alias", function () {
        const alias =
            "HIQQHWKEWBU4IMVRHQKA7ZWXRB5MTVOE3VVIZH75H7ASQSIKXUEDCEGU";
        const publicKey =
            "03d944b069c432b13c140fe6d7887ac9d5c4dd6a8c9ffd3fc128490abd083110d4";
        const result = EntityIdHelper.publicKeyToAlias(publicKey);
        expect(result).to.eql(alias);
    });

    it("should serialize hollow account evmAddress key to alias", function () {
        const alias = "ADYQKZW5EGPUZ63YPBMLTEE2I2ATDXAL";
        const evmAddress = "0x00f10566dd219f4cfb787858b9909a468131dc0b";
        const result = EntityIdHelper.publicKeyToAlias(evmAddress);
        expect(result).to.eql(alias);
    });

    describe("fromEvmAddress", function () {
        it("keeps shard and realm Longs from another copy of the long package exact", function () {
            const shard = longFromOtherCopy("9007199254740993");
            const realm = longFromOtherCopy("9007199254740993");
            expect(shard instanceof Long).to.be.false;

            const [shardLong, realmLong, num] = EntityIdHelper.fromEvmAddress(
                shard,
                realm,
                "0x000000000000000000000000000000000000000a",
            );

            expect(shardLong).to.be.instanceOf(Long);
            expect(shardLong.toString()).to.equal("9007199254740993");
            expect(realmLong.toString()).to.equal("9007199254740993");
            expect(num.toString()).to.equal("10");
        });
    });
    describe("_parseAddress()", function () {
        const ledgerId = LedgerId.MAINNET._ledgerId;

        it("should return status 2 for an address without checksum", function () {
            const result = EntityIdHelper._parseAddress(ledgerId, "0.0.123");
            expect(result.status).to.equal(2);
            expect(result.noChecksumFormat).to.equal("0.0.123");
            expect(result.withChecksumFormat).to.equal("0.0.123-vfmkw");
        });

        it("should return status 3 for an address with a correct checksum", function () {
            const result = EntityIdHelper._parseAddress(
                ledgerId,
                "0.0.123-vfmkw",
            );
            expect(result.status).to.equal(3);
        });

        it("should return status 1 for an address with a wrong checksum", function () {
            const result = EntityIdHelper._parseAddress(
                ledgerId,
                "0.0.123-abcde",
            );
            expect(result.status).to.equal(1);
            expect(result.correctChecksum).to.equal("vfmkw");
        });

        it("should return status 0 for malformed input", function () {
            for (const text of ["0.0.12ab34", "0.0", "abc", "0.0.123-ABCDE"]) {
                expect(
                    EntityIdHelper._parseAddress(ledgerId, text).status,
                ).to.equal(0);
            }
        });
    });
});
