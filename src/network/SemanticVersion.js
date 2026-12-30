// SPDX-License-Identifier: Apache-2.0

import * as HieroProto from "@hiero-ledger/proto";
/**
 * Represents a semantic versioning structure for software components.
 *
 * This class encapsulates the major, minor, and patch version numbers, plus the
 * optional pre-release and build metadata strings, following the Semantic
 * Versioning (SemVer) specification.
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
        /**
         * The pre-release version, such as `"alpha.1"`; `""` when there is none.
         *
         * @readonly
         */
        this.pre = props.pre != null ? props.pre : "";
        /**
         * The build metadata, such as `"build.42"`; `""` when there is none.
         *
         * @readonly
         */
        this.build = props.build != null ? props.build : "";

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
            pre: version.pre != null ? version.pre : "",
            build: version.build != null ? version.build : "",
        });
    }

    /**
     * @internal
     * @returns {HieroProto.proto.ISemanticVersion}
     */
    _toProtobuf() {
        /** @type {HieroProto.proto.ISemanticVersion} */
        const version = {
            major: this.major,
            minor: this.minor,
            patch: this.patch,
        };

        // Leave empty strings out, so a version without them encodes to the
        // same bytes as before.
        if (this.pre !== "") {
            version.pre = this.pre;
        }

        if (this.build !== "") {
            version.build = this.build;
        }

        return version;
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

    /**
     * Returns the version as `major.minor.patch`, followed by `-pre` and
     * `+build` when they are set, for example `"0.58.3-rc.1+abc123"`.
     *
     * @returns {string}
     */
    toString() {
        let version = `${this.major}.${this.minor}.${this.patch}`;

        if (this.pre !== "") {
            version += `-${this.pre}`;
        }

        if (this.build !== "") {
            version += `+${this.build}`;
        }

        return version;
    }
}
