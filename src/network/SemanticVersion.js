// SPDX-License-Identifier: Apache-2.0

import * as HieroProto from "@hiero-ledger/proto";
/**
 * Represents a semantic versioning structure for software components.
 *
 * This class encapsulates the major, minor, and patch version numbers, following
 * the Semantic Versioning (SemVer) specification. It provides methods for creating,
 * comparing, and manipulating version numbers, ensuring that versioning adheres to
 * the SemVer rules. Optional `pre` and `build` strings map to proto fields 4 and 5.
 */
export default class SemanticVersion {
    /**
     * @private
     * @param {object} props
     * @param {number} props.major
     * @param {number} props.minor
     * @param {number} props.patch
     * @param {string} [props.pre]
     * @param {string} [props.build]
     */
    constructor(props) {
        /** @readonly */
        this.major = props.major;
        /** @readonly */
        this.minor = props.minor;
        /** @readonly */
        this.patch = props.patch;
        /** @readonly */
        this.pre = props.pre ?? "";
        /** @readonly */
        this.build = props.build ?? "";

        Object.freeze(this);
    }

    /**
     * @internal
     * @param {HieroProto.proto.ISemanticVersion} version
     * @returns {SemanticVersion}
     */
    static _fromProtobuf(version) {
        return new SemanticVersion({
            major: /** @type {number} */ (version.major),
            minor: /** @type {number} */ (version.minor),
            patch: /** @type {number} */ (version.patch),
            pre: version.pre ?? "",
            build: version.build ?? "",
        });
    }

    /**
     * @internal
     * @returns {HieroProto.proto.ISemanticVersion}
     */
    _toProtobuf() {
        /** @type {HieroProto.proto.ISemanticVersion} */
        const proto = {
            major: this.major,
            minor: this.minor,
            patch: this.patch,
        };

        // Omit empty strings so versions without pre/build encode the same
        // bytes as before and existing tests keep matching the encoder output.
        if (this.pre !== "") {
            proto.pre = this.pre;
        }
        if (this.build !== "") {
            proto.build = this.build;
        }

        return proto;
    }

    /**
     * @returns {string}
     */
    toString() {
        let result = `${this.major}.${this.minor}.${this.patch}`;
        if (this.pre !== "") {
            result += `-${this.pre}`;
        }
        if (this.build !== "") {
            result += `+${this.build}`;
        }
        return result;
    }

    /**
     * @param {Uint8Array} bytes
     * @returns {SemanticVersion}
     */
    static fromBytes(bytes) {
        return SemanticVersion._fromProtobuf(
            HieroProto.proto.SemanticVersion.decode(bytes),
        );
    }

    /**
     * @returns {Uint8Array}
     */
    toBytes() {
        return HieroProto.proto.SemanticVersion.encode(
            this._toProtobuf(),
        ).finish();
    }
}
