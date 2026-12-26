// SPDX-License-Identifier: Apache-2.0

import * as HieroProto from "@hiero-ledger/proto";
import TokenId from "../token/TokenId.js";
import Long from "long";
import { parseEntityNum } from "../EntityIdHelper.js";

/**
 * The ID for a crypto-currency token on Hedera.
 *
 * @augments {EntityId<HieroProto.proto.INftID>}
 */
export default class NftId {
    /**
     * @param {TokenId} token
     * @param {number | Long} serial
     */
    constructor(token, serial) {
        this.tokenId = token;
        this.serial =
            typeof serial === "number" ? Long.fromNumber(serial) : serial;

        Object.freeze(this);
    }

    /**
     * @param {string} text
     * @returns {NftId}
     */
    static fromString(text) {
        const hasSlash = text.includes("/");
        const hasAt = text.includes("@");

        if (!hasSlash && !hasAt) {
            throw new Error(
                "invalid format for NftId: use [token]/[serial] or [token]@[serial]",
            );
        }

        const strings = hasSlash ? text.split("/") : text.split("@");

        if (strings.length !== 2) {
            throw new Error(
                "invalid format for NftId: use [token]/[serial] or [token]@[serial]",
            );
        }

        for (const string of strings) {
            if (string === "") {
                throw new Error(
                    "invalid format for NftId: use [token]/[serial] or [token]@[serial]",
                );
            }
        }

        if (!/^\d+$/.test(strings[1])) {
            throw new Error(
                "invalid format for NftId: use [token]/[serial] or [token]@[serial]",
            );
        }

        const token = TokenId.fromString(strings[0]);
        const serial = parseEntityNum(strings[1], text);

        return new NftId(token, serial);
    }

    /**
     * @internal
     * @param {HieroProto.proto.INftID} id
     * @returns {NftId}
     */
    static _fromProtobuf(id) {
        if (id.token_ID == null) {
            throw new Error("token_ID is required");
        }

        return new NftId(
            TokenId._fromProtobuf(id.token_ID),
            id.serialNumber != null ? id.serialNumber : Long.ZERO,
        );
    }

    /**
     * @param {Uint8Array} bytes
     * @returns {NftId}
     */
    static fromBytes(bytes) {
        return NftId._fromProtobuf(HieroProto.proto.NftID.decode(bytes));
    }

    /**
     * @internal
     * @returns {HieroProto.proto.INftID}
     */
    _toProtobuf() {
        return {
            token_ID: this.tokenId._toProtobuf(),
            serialNumber: Long.fromValue(
                this.serial !== undefined ? this.serial : 0,
            ),
        };
    }

    /**
     * Returns `true` when both NFT IDs have the same token ID and serial
     * number. The checksum of the token ID is ignored.
     *
     * @param {NftId} other
     * @returns {boolean}
     */
    equals(other) {
        return (
            this.tokenId.equals(other.tokenId) && this.serial.eq(other.serial)
        );
    }

    /**
     * @returns {string}
     */
    toString() {
        return `${this.tokenId.toString()}/${this.serial.toString()}`;
    }

    /**
     * @returns {Uint8Array}
     */
    toBytes() {
        return HieroProto.proto.NftID.encode(this._toProtobuf()).finish();
    }
}
