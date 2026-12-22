// SPDX-License-Identifier: Apache-2.0

import HookCall from "./HookCall.js";
import EvmHookCall from "./EvmHookCall.js";

/**
 * @namespace proto
 * @typedef {import("@hiero-ledger/proto").proto.IHookCall} HieroProto.proto.IHookCall
 * @typedef {import("long").default} Long
 */

/**
 * @typedef {typeof import("./FungibleHookType.js").default} FungibleHookType
 * @typedef {FungibleHookType[keyof FungibleHookType]} FungibleHookTypeValue
 */

/**
 * A typed hook call for fungible (HBAR and FT) transfers.
 */
class FungibleHookCall extends HookCall {
    /**
     * @param {object} props
     * @param {Long} [props.hookId]
     * @param {import("../hooks/EvmHookCall.js").default} [props.evmHookCall]
     * @param {FungibleHookTypeValue} props.type - One of FungibleHookType.PRE_TX_ALLOWANCE_HOOK or FungibleHookType.PRE_POST_TX_ALLOWANCE_HOOK
     */
    constructor(props) {
        super(props);

        if (props.type == null) {
            throw new Error("type cannot be null");
        }

        /**
         * The type of fungible hook
         * @private
         * @type {FungibleHookTypeValue}
         */
        this._type = props.type;
    }

    /**
     * @returns {FungibleHookTypeValue}
     */
    get type() {
        return this._type;
    }

    /**
     * Whether two hook calls describe the same hook invocation: same type,
     * hook id, and EVM call data / gas limit.
     *
     * @internal
     * @param {FungibleHookCall} other
     * @returns {boolean}
     */
    equals(other) {
        if (other == null || this._type !== other.type) {
            return false;
        }

        const hookId = this.hookId;
        const otherHookId = other.hookId;
        const hookIdsEqual =
            hookId == null || otherHookId == null
                ? hookId == null && otherHookId == null
                : String(hookId) === String(otherHookId);
        if (!hookIdsEqual) {
            return false;
        }

        const evmHookCall = this.evmHookCall;
        const otherEvmHookCall = other.evmHookCall;
        if (evmHookCall == null || otherEvmHookCall == null) {
            return evmHookCall == null && otherEvmHookCall == null;
        }

        const gasLimit = evmHookCall.gasLimit;
        const otherGasLimit = otherEvmHookCall.gasLimit;
        const gasLimitsEqual =
            gasLimit == null || otherGasLimit == null
                ? gasLimit == null && otherGasLimit == null
                : String(gasLimit) === String(otherGasLimit);
        if (!gasLimitsEqual) {
            return false;
        }

        const data = evmHookCall.data;
        const otherData = otherEvmHookCall.data;
        if (data == null || otherData == null) {
            return data == null && otherData == null;
        }

        return (
            data.length === otherData.length &&
            data.every((byte, index) => byte === otherData[index])
        );
    }

    /**
     * @internal
     * @param {HieroProto.proto.IHookCall} hookCall
     * @param {FungibleHookTypeValue} type
     * @returns {FungibleHookCall}
     */
    static _fromProtobufWithType(hookCall, type) {
        return new FungibleHookCall({
            hookId: hookCall.hookId != null ? hookCall.hookId : undefined,
            evmHookCall: hookCall.evmHookCall
                ? EvmHookCall._fromProtobuf(hookCall.evmHookCall)
                : undefined,
            type,
        });
    }
}

export default FungibleHookCall;
