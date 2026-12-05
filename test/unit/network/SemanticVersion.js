// SPDX-License-Identifier: Apache-2.0

import * as HieroProto from "@hiero-ledger/proto";
import SemanticVersion from "../../../src/network/SemanticVersion.js";

describe("SemanticVersion", function () {
    it("constructor stores major, minor and patch and freezes the instance", function () {
        const version = new SemanticVersion({ major: 1, minor: 2, patch: 3 });

        expect(version.major).to.equal(1);
        expect(version.minor).to.equal(2);
        expect(version.patch).to.equal(3);
        expect(version.pre).to.equal("");
        expect(version.build).to.equal("");
        expect(Object.isFrozen(version)).to.be.true;
    });

    it("_fromProtobuf populates all fields", function () {
        const version = SemanticVersion._fromProtobuf({
            major: 4,
            minor: 5,
            patch: 6,
            pre: "rc.1",
            build: "abc123",
        });

        expect(version.major).to.equal(4);
        expect(version.minor).to.equal(5);
        expect(version.patch).to.equal(6);
        expect(version.pre).to.equal("rc.1");
        expect(version.build).to.equal("abc123");
    });

    it("_toProtobuf returns the plain protobuf object", function () {
        const version = new SemanticVersion({ major: 7, minor: 8, patch: 9 });

        expect(version._toProtobuf()).to.deep.equal({
            major: 7,
            minor: 8,
            patch: 9,
        });
    });

    it("_toProtobuf omits empty pre and build", function () {
        const version = new SemanticVersion({
            major: 1,
            minor: 0,
            patch: 0,
            pre: "",
            build: "",
        });

        expect(version._toProtobuf()).to.deep.equal({
            major: 1,
            minor: 0,
            patch: 0,
        });
        expect(version._toProtobuf().pre).to.be.undefined;
        expect(version._toProtobuf().build).to.be.undefined;
    });

    it("_toProtobuf includes non-empty pre and build", function () {
        const version = new SemanticVersion({
            major: 0,
            minor: 58,
            patch: 3,
            pre: "rc.1",
            build: "abc123",
        });

        expect(version._toProtobuf()).to.deep.equal({
            major: 0,
            minor: 58,
            patch: 3,
            pre: "rc.1",
            build: "abc123",
        });
    });

    it("toBytes and fromBytes round-trip preserves all values", function () {
        const version = new SemanticVersion({
            major: 10,
            minor: 11,
            patch: 12,
            pre: "beta.2",
            build: "deadbeef",
        });

        const decoded = SemanticVersion.fromBytes(version.toBytes());

        expect(decoded.major).to.equal(10);
        expect(decoded.minor).to.equal(11);
        expect(decoded.patch).to.equal(12);
        expect(decoded.pre).to.equal("beta.2");
        expect(decoded.build).to.equal("deadbeef");
    });

    it("toBytes matches the protobuf encoder output", function () {
        const version = new SemanticVersion({ major: 1, minor: 2, patch: 3 });

        const expected = HieroProto.proto.SemanticVersion.encode({
            major: 1,
            minor: 2,
            patch: 3,
        }).finish();

        expect(version.toBytes()).to.deep.equal(expected);
    });

    it("fromBytes keeps pre and build from encoded protobuf", function () {
        const bytes = HieroProto.proto.SemanticVersion.encode({
            major: 0,
            minor: 58,
            patch: 3,
            pre: "rc.1",
            build: "abc123",
        }).finish();

        const version = SemanticVersion.fromBytes(bytes);

        expect(version.pre).to.equal("rc.1");
        expect(version.build).to.equal("abc123");
        expect(
            HieroProto.proto.SemanticVersion.decode(version.toBytes()).pre,
        ).to.equal("rc.1");
        expect(
            HieroProto.proto.SemanticVersion.decode(version.toBytes()).build,
        ).to.equal("abc123");
    });

    it("toString follows SemVer 2.0 with optional pre and build", function () {
        expect(
            new SemanticVersion({ major: 1, minor: 2, patch: 3 }).toString(),
        ).to.equal("1.2.3");
        expect(
            new SemanticVersion({
                major: 1,
                minor: 2,
                patch: 3,
                pre: "rc.1",
            }).toString(),
        ).to.equal("1.2.3-rc.1");
        expect(
            new SemanticVersion({
                major: 1,
                minor: 2,
                patch: 3,
                build: "abc123",
            }).toString(),
        ).to.equal("1.2.3+abc123");
        expect(
            new SemanticVersion({
                major: 0,
                minor: 58,
                patch: 3,
                pre: "rc.1",
                build: "abc123",
            }).toString(),
        ).to.equal("0.58.3-rc.1+abc123");
    });
});
