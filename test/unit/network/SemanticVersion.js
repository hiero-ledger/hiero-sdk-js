// SPDX-License-Identifier: Apache-2.0

import * as HieroProto from "@hiero-ledger/proto";
import SemanticVersion from "../../../src/network/SemanticVersion.js";

describe("SemanticVersion", function () {
    it("constructor stores major, minor and patch and freezes the instance", function () {
        const version = new SemanticVersion({ major: 1, minor: 2, patch: 3 });

        expect(version.major).to.equal(1);
        expect(version.minor).to.equal(2);
        expect(version.patch).to.equal(3);
        expect(Object.isFrozen(version)).to.be.true;
    });

    it("_fromProtobuf populates all fields", function () {
        const version = SemanticVersion._fromProtobuf({
            major: 4,
            minor: 5,
            patch: 6,
        });

        expect(version.major).to.equal(4);
        expect(version.minor).to.equal(5);
        expect(version.patch).to.equal(6);
    });

    it("_toProtobuf returns the plain protobuf object", function () {
        const version = new SemanticVersion({ major: 7, minor: 8, patch: 9 });

        expect(version._toProtobuf()).to.deep.equal({
            major: 7,
            minor: 8,
            patch: 9,
        });
    });

    it("toBytes and fromBytes round-trip preserves all values", function () {
        const version = new SemanticVersion({
            major: 10,
            minor: 11,
            patch: 12,
        });

        const decoded = SemanticVersion.fromBytes(version.toBytes());

        expect(decoded.major).to.equal(10);
        expect(decoded.minor).to.equal(11);
        expect(decoded.patch).to.equal(12);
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

    it("constructor defaults pre and build to empty strings", function () {
        const version = new SemanticVersion({ major: 1, minor: 2, patch: 3 });

        expect(version.pre).to.equal("");
        expect(version.build).to.equal("");
    });

    it("constructor stores pre and build", function () {
        const version = new SemanticVersion({
            major: 1,
            minor: 2,
            patch: 3,
            pre: "alpha.1",
            build: "build.42",
        });

        expect(version.pre).to.equal("alpha.1");
        expect(version.build).to.equal("build.42");
    });

    it("_fromProtobuf reads pre and build", function () {
        const version = SemanticVersion._fromProtobuf({
            major: 0,
            minor: 58,
            patch: 3,
            pre: "rc.1",
            build: "abc123",
        });

        expect(version.pre).to.equal("rc.1");
        expect(version.build).to.equal("abc123");
    });

    it("_toProtobuf writes pre and build when they are set", function () {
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

    it("fromBytes keeps pre and build encoded by the protobuf encoder", function () {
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
        expect(version.toBytes()).to.deep.equal(bytes);
    });

    it("toBytes and fromBytes round-trip preserves pre and build", function () {
        const version = new SemanticVersion({
            major: 1,
            minor: 0,
            patch: 0,
            pre: "beta",
            build: "exp.sha.5114f85",
        });

        const decoded = SemanticVersion.fromBytes(version.toBytes());

        expect(decoded.pre).to.equal("beta");
        expect(decoded.build).to.equal("exp.sha.5114f85");
    });

    it("toString returns major.minor.patch with -pre and +build when set", function () {
        expect(
            new SemanticVersion({ major: 0, minor: 58, patch: 3 }).toString(),
        ).to.equal("0.58.3");
        expect(
            new SemanticVersion({
                major: 0,
                minor: 58,
                patch: 3,
                pre: "rc.1",
            }).toString(),
        ).to.equal("0.58.3-rc.1");
        expect(
            new SemanticVersion({
                major: 0,
                minor: 58,
                patch: 3,
                build: "abc123",
            }).toString(),
        ).to.equal("0.58.3+abc123");
        expect(
            String(
                new SemanticVersion({
                    major: 0,
                    minor: 58,
                    patch: 3,
                    pre: "rc.1",
                    build: "abc123",
                }),
            ),
        ).to.equal("0.58.3-rc.1+abc123");
    });
});
