// SPDX-License-Identifier: Apache-2.0

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { proto } from "@hiero-ledger/proto";
import Long from "long";
import { keccak256 } from "ethers";
import { vi } from "vitest";
import Mocker from "../Mocker.js";
import vectors from "../utils/ClprOwnershipVectors.js";
import { makeLedgerConfigurationResponse } from "../utils/ClprLedgerConfiguration.js";
import { makeEndpointManifestResponse } from "../utils/ClprEndpointManifest.js";
import { applyMaxTransactionFee } from "../../../examples/clpr/transaction-fee.js";
import FakeHttpTransport, { jsonResponse } from "../utils/FakeHttpTransport.js";
import {
    CHANNEL,
    CONNECTOR,
    channelRow,
    connectorRow,
} from "../utils/ClprMirror.js";

// Load the CommonJS TCK in its own package context, as its server does.
const tckRequire = createRequire(
    new URL("../../../tck/package.json", import.meta.url),
);
tckRequire("ts-node").register({
    project: fileURLToPath(
        new URL("../../../tck/tsconfig.json", import.meta.url),
    ),
    transpileOnly: true,
});
const sdk = tckRequire("@hiero-ledger/sdk");
const registry = tckRequire("./sdk_data.ts").sdk;
const methods = tckRequire("./methods/index.ts").default;
const express = tckRequire("express");
const { Client: GrpcClient } = tckRequire("@grpc/grpc-js");
const { convertToKeyListHex } = tckRequire("./utils/key.ts");
const { CustomError } = tckRequire("./utils/custom-error.ts");

// Keep the real HTTP handler and JSON-RPC middleware, without binding a socket.
let app;
const listen = vi
    .spyOn(express.application, "listen")
    .mockImplementation(function () {
        app = this;
    });
try {
    tckRequire("./server.ts");
} finally {
    listen.mockRestore();
}

function rpc(method, params) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        const socket = new Duplex({
            read() {},
            write(chunk, _encoding, callback) {
                chunks.push(Buffer.from(chunk));
                callback();
            },
        });
        const request = new IncomingMessage(socket);
        const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
        request.method = "POST";
        request.url = "/";
        request.complete = true;
        request.headers = {
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(body)),
        };
        const response = new ServerResponse(request);
        response.assignSocket(socket);
        response.on("finish", () => {
            try {
                const output = Buffer.concat(chunks).toString();
                resolve(
                    JSON.parse(output.slice(output.indexOf("\r\n\r\n") + 4)),
                );
            } catch (error) {
                reject(error);
            } finally {
                socket.destroy();
            }
        });
        socket.on("error", reject);
        app(request, response);
        request.push(body);
        request.push(null);
    });
}

const sessionId = "clpr-adapter";
const uint64Max = "18446744073709551615";
const stake = "9223372036854775807";
const vector = vectors.vectors[0];
const ownershipKey = (value) =>
    value.signatureScheme === "ECDSA_SECP256K1"
        ? sdk.PrivateKey.fromStringECDSA(value.privateKeyOrSeed)
        : sdk.PrivateKey.fromStringED25519(value.privateKeyOrSeed);
const signer = ownershipKey(vectors.vectors[1]);
const hex = (value) => Buffer.from(value).toString("hex");
const throttleParams = {
    maxMessagesPerBundle: 8,
    maxMessagePayloadBytes: 1024,
    maxGasPerMessage: "9007199254740993",
    maxQueueDepth: 16,
    maxSyncBytes: uint64Max,
    maxLocalEndpoints: 0,
    maxPeerEndpoints: 0,
};
const identity = ownershipKey(vector);
const reusableConnectorId = keccak256(
    `0x${vector.publicKey}${vectors.salt}`,
).slice(2);
const transactionCases = [
    [
        "createClprChannel",
        "createChannel",
        {
            channelId: vectors.channelId,
            salt: vectors.salt,
            verifierContract: "1.2.345",
            peerVerifier: "05ff",
            configProofBytes: "ff0007",
            endpointManifestProofBytes: "",
        },
    ],
    [
        "deleteClprChannel",
        "deleteChannel",
        {
            channelId: vectors.channelId,
            ownershipCommitment: vector.channelCommitment,
        },
    ],
    [
        "submitClprBundle",
        "submitBundle",
        {
            channelId: vectors.channelId,
            bundlePayload: "ff00807f",
            expectedCachedManifestVersion: "18446744073709551615",
        },
    ],
    [
        "createClprConnector",
        "createConnector",
        {
            channelId: vectors.channelId,
            connectorId: reusableConnectorId,
            salt: vectors.salt,
            identityKey: identity.publicKey.toStringDer(),
            connectorContract: "1.2.346",
            adminKey: signer.publicKey.toStringDer(),
            lockedStake: stake,
        },
    ],
    [
        "deleteClprConnector",
        "deleteConnector",
        {
            channelId: vectors.channelId,
            connectorId: reusableConnectorId,
            stakeRecipient: "1.2.347",
        },
    ],
    [
        "updateClprLedgerConfiguration",
        "updateLedgerConfiguration",
        { throttles: throttleParams },
    ],
];
const queryNames = ["getClprLedgerConfiguration", "getClprEndpointManifest"];
const names = [
    ...transactionCases.map(([name]) => name),
    ...queryNames,
    "getMirrorNodeClprChannel",
    "getMirrorNodeClprConnector",
];

function requireMethod(name) {
    expect(methods[name], `TCK loader must discover ${name}`).toBeTypeOf(
        "function",
    );
}

function receipt(status = proto.ResponseCodeEnum.SUCCESS) {
    return {
        response: {
            transactionGetReceipt: {
                header: { nodeTransactionPrecheckCode: 0 },
                receipt: { status },
            },
        },
    };
}

function decodeTransaction(signed) {
    return sdk.Transaction.fromBytes(
        proto.TransactionList.encode({
            transactionList: [
                {
                    signedTransactionBytes:
                        proto.SignedTransaction.encode(signed).finish(),
                },
            ],
        }).finish(),
    );
}

// The shared contract lives in hiero-sdk-tck. Normal SDK tests need no sibling checkout.
function sharedFixture(name, reviver) {
    const dir = process.env.CLPR_TCK_FIXTURES;
    if (!dir) return { cases: [] };
    const file = join(dir, name);
    const fixture = JSON.parse(readFileSync(file, "utf8"), reviver);
    if (fixture.formatVersion !== 1 || !fixture.cases?.length) {
        throw new Error("Unsupported or empty CLPR fixture: " + file);
    }
    return fixture;
}

function decodeProofField(field, value) {
    switch (field) {
        case "serviceAddress":
        case "initialTrustAnchor":
        case "initialTrustAnchorId":
        case "tlsCertificate":
        case "accountId":
            return Buffer.from(value, "hex");
        case "version":
        case "maxGasPerMessage":
        case "maxSyncBytes":
            return Long.fromString(value, true);
        case "seconds":
            return Long.fromString(value);
        default:
            return value;
    }
}

// Decode only the wire response, leaving the expected JSON untouched.
const proofs = sharedFixture("proof-queries.json", (key, value) =>
    key === "protobufResponse"
        ? JSON.parse(JSON.stringify(value), decodeProofField)
        : value,
);

// Keep integer tokens above 2^53 intact when jsonResponse serializes the HTTP body.
const mirror = sharedFixture("mirror-lookups.json", (_key, value, context) =>
    typeof value === "number" && !Number.isSafeInteger(value)
        ? JSON.rawJSON(context.source)
        : value,
);

function checkPayment(payment, expected) {
    if (!payment?.signedTransactionBytes?.length) {
        expect(expected.tinybars).toBe("0");
        return;
    }
    const signed = proto.SignedTransaction.decode(
        payment.signedTransactionBytes,
    );
    if (expected.signed) expect(Mocker.verifySignatures(signed)).toBe(true);
    const transfers = proto.TransactionBody.decode(signed.bodyBytes)
        .cryptoTransfer.transfers.accountAmounts;
    const paid = transfers.reduce(
        (total, { amount }) =>
            amount.isPositive() ? total + BigInt(amount.toString()) : total,
        0n,
    );
    if (expected.atLeastTinybars != null) {
        expect(paid).toBeGreaterThanOrEqual(BigInt(expected.atLeastTinybars));
    } else {
        expect(paid).toBe(BigInt(expected.tinybars));
    }
}

describe("CLPR TCK adapter", function () {
    let mock;
    let client;
    let unaryRequests;

    beforeEach(function () {
        unaryRequests = vi.spyOn(GrpcClient.prototype, "makeUnaryRequest");
    });

    afterEach(function () {
        registry.removeClient(sessionId);
        registry.removeClient(`${sessionId}-other`);
        client?.close();
        mock?.client.close();
        mock?.servers.close();
        unaryRequests.mockRestore();
        client = undefined;
        mock = undefined;
    });

    async function connect(responses, withOperator = true) {
        mock = await Mocker.withResponses([responses]);
        const network = Object.fromEntries(
            Object.entries(mock.client.network).map(([address, accountId]) => [
                address.replace("0.0.0.0:", "127.0.0.1:"),
                accountId.toString(),
            ]),
        );
        client = sdk.Client.forNetwork(network, {
            scheduleNetworkUpdate: false,
        }).setMaxAttempts(1);
        if (withOperator) client.setOperator("0.0.1854", signer);
        registry.setClient(client, sessionId);
        registry.setClient(
            sdk.Client.forNetwork(
                { "127.0.0.1:1": "0.0.4" },
                { scheduleNetworkUpdate: false },
            ),
            `${sessionId}-other`,
        );
    }

    async function submit(
        name,
        params,
        status = proto.ResponseCodeEnum.SUCCESS,
    ) {
        requireMethod(name);
        let signed;
        let body;
        await connect([
            {
                call(request) {
                    signed = proto.SignedTransaction.decode(
                        request.signedTransactionBytes,
                    );
                    body = proto.TransactionBody.decode(signed.bodyBytes);
                    return { nodeTransactionPrecheckCode: 0 };
                },
            },
            receipt(status),
        ]);
        const response = await rpc(name, {
            ...params,
            sessionId,
            commonTransactionParams: {
                transactionId: "0.0.1854@1700000000.000000001",
                maxTransactionFee: 123456789,
                memo: "CLPR adapter",
                signers:
                    name === "createClprConnector"
                        ? [signer.toStringDer(), identity.toStringDer()]
                        : [signer.toStringDer()],
            },
        });
        return { response, signed, body };
    }

    for (const {
        id,
        method,
        params,
        hapiResponses,
        expected,
    } of proofs.cases) {
        it("shared fixture " + id, async function () {
            const field =
                method === "getClprEndpointManifest"
                    ? "clprGetEndpointManifest"
                    : "clprGetLedgerConfiguration";
            const requests = [];
            await connect(
                hapiResponses.map((step) => ({
                    call(request) {
                        requests.push(request[field]);
                        const answer = proofs.answers[step.answer];
                        const header = {
                            nodeTransactionPrecheckCode: 0,
                            responseType: proto.ResponseType[step.responseType],
                            cost: Long.fromString(
                                step.costTinybars ?? "0",
                                true,
                            ),
                        };
                        if (!answer) return { [field]: { header } };
                        return {
                            [answer.protobufField]: {
                                ...answer.protobufResponse,
                                header,
                                [answer.proofField]: Buffer.from(
                                    step.proofHex,
                                    "hex",
                                ),
                            },
                        };
                    },
                })),
            );
            const response = await rpc(method, { ...params, sessionId });
            expect(
                requests.map(
                    ({ header }) =>
                        header.responseType ?? proto.ResponseType.ANSWER_ONLY,
                ),
            ).toEqual(
                expected.requests.map((type) => proto.ResponseType[type]),
            );
            const rpcName =
                method === "getClprEndpointManifest"
                    ? "getEndpointManifest"
                    : "getLedgerConfiguration";
            expect(unaryRequests.mock.calls.map(([path]) => path)).toEqual(
                expected.requests.map(() => "/proto.ClprService/" + rpcName),
            );
            if (expected.error) {
                expect(response.error).toMatchObject({
                    code: expected.error.code,
                });
                expect(response.error.data.message).toMatch(/exceeds max/i);
                return;
            }
            const answer = proofs.answers[expected.result.answer];
            expect(response.error).toBeUndefined();
            expect(response.result).toEqual({
                ...answer.jsonRpcResult,
                [answer.proofField]: expected.result.proofHex,
            });
            const last = requests.at(-1);
            if (expected.forManifestRecovery != null) {
                expect(last.forManifestRecovery ?? false).toBe(
                    expected.forManifestRecovery,
                );
            }
            checkPayment(last.header.payment, expected.payment);
        });
    }

    it("loads existing methods and runs the existing server without opening a socket", async function () {
        expect(methods.createNode).toBeTypeOf("function");
        const errorLog = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        try {
            const response = await rpc("getAccountInfo", {
                sessionId: "not-registered",
            });
            expect(response.error).toMatchObject({
                code: -32603,
                message: "Internal error",
                data: {
                    message: "Client not set up for session: not-registered",
                },
            });
        } finally {
            errorLog.mockRestore();
        }
    });

    it.each(names)("discovers %s through the existing loader", function (name) {
        requireMethod(name);
    });

    it("exports exactly the ten CLPR RPC methods, keeping helpers private", function () {
        for (const name of names) requireMethod(name);
        expect(Object.keys(tckRequire("./methods/clpr.ts")).sort()).toEqual(
            [...names].sort(),
        );
    });

    it.each(["methods", "params", "response"])(
        "keeps %s/clpr.ts free of raw proof setters",
        function (folder) {
            const path = new URL(
                `../../../tck/${folder}/clpr.ts`,
                import.meta.url,
            );
            expect(existsSync(path), `TCK ${folder}/clpr.ts must exist`).toBe(
                true,
            );
            expect(readFileSync(path, "utf8")).not.toMatch(
                /setPublicKey|setSignature|setSignatureScheme/,
            );
        },
    );

    it.each([
        [
            "createClprConnector",
            { identityKey: signer.toStringDer() },
            "identityKey must be an Ed25519 or ECDSA public key string",
        ],
        [
            "createClprConnector",
            { identityKey: "ff" },
            "identityKey must be an Ed25519 or ECDSA public key string",
        ],
        [
            "createClprConnector",
            { adminKey: "ff" },
            "adminKey must be an SDK key string",
        ],
        [
            "updateClprLedgerConfiguration",
            {
                throttles: {
                    ...throttleParams,
                    maxGasPerMessage: "not-a-uint64",
                },
            },
            "uint64 must be an unsigned decimal string",
        ],
        [
            "updateClprLedgerConfiguration",
            {
                throttles: {
                    ...throttleParams,
                    maxGasPerMessage: "18446744073709551616",
                },
            },
            "uint64 must fit in 64 unsigned bits",
        ],
        [
            "createClprConnector",
            { lockedStake: "not-tinybars" },
            "uint64 must be an unsigned decimal string",
        ],
        [
            "createClprConnector",
            { lockedStake: "0.5" },
            "uint64 must be an unsigned decimal string",
        ],
        [
            "createClprConnector",
            { lockedStake: "-1" },
            "uint64 must be an unsigned decimal string",
        ],
        [
            "createClprConnector",
            { lockedStake: 0 },
            "uint64 must be an unsigned decimal string",
        ],
        [
            "createClprConnector",
            { lockedStake: "9223372036854775808" },
            "lockedStake must be a valid tinybar amount",
        ],
    ])(
        "%s reports adapter-owned validation as the existing invalid-params error %#",
        async function (name, overrides, message) {
            requireMethod(name);
            const params = transactionCases.find(
                ([method]) => method === name,
            )[2];
            const error = await methods[name]({
                ...params,
                ...overrides,
                sessionId,
            }).catch((caught) => caught);

            expect(error).toMatchObject({
                code: -32602,
                message: `invalid parameters: ${message}`,
            });
            expect(error).toBeInstanceOf(CustomError);
            expect(unaryRequests).not.toHaveBeenCalled();
        },
    );

    it.each([undefined, "", "00".repeat(31), "00".repeat(33)])(
        "createClprConnector rejects a missing or malformed channelId (%j) before RPC",
        async function (channelId) {
            await connect([]);
            await expect(
                methods.createClprConnector({
                    sessionId,
                    ...transactionCases.find(
                        ([name]) => name === "createClprConnector",
                    )[2],
                    channelId,
                }),
            ).rejects.toThrow(/channelId/);
            expect(unaryRequests).not.toHaveBeenCalled();
        },
    );

    it.each(transactionCases)(
        "%s builds the SDK transaction, applies common parameters and returns SUCCESS",
        async function (name, rpcName, params) {
            const { response, signed, body } = await submit(name, params);
            const transaction = decodeTransaction(signed);
            expect(response.result).toMatchObject({ status: "SUCCESS" });
            expect(unaryRequests.mock.calls.map(([path]) => path)).toEqual([
                `/proto.ClprService/${rpcName}`,
                "/proto.CryptoService/getTransactionReceipts",
            ]);
            expect(Mocker.verifySignatures(signed)).toBe(true);
            expect(body.memo).toBe("CLPR adapter");
            expect(body.transactionFee.toString()).toBe("123456789");
            expect(transaction.transactionId.toString()).toBe(
                "0.0.1854@1700000000.000000001",
            );
            const data =
                body[`clpr${rpcName[0].toUpperCase()}${rpcName.slice(1)}`];
            expect(data).toBeDefined();
            for (const field of [
                "channelId",
                "connectorId",
                "salt",
                "ownershipCommitment",
                "peerVerifier",
                "bundlePayload",
                "configProofBytes",
                "endpointManifestProofBytes",
            ]) {
                if (params[field] != null)
                    expect(hex(data[field])).toBe(params[field]);
            }
            if (params.verifierContract)
                expect(transaction.verifierContract.toString()).toBe("1.2.345");
            if (params.connectorContract)
                expect(transaction.connectorContract.toString()).toBe(
                    "1.2.346",
                );
            if (params.stakeRecipient)
                expect(transaction.stakeRecipient.toString()).toBe("1.2.347");
            if (params.lockedStake)
                expect(data.lockedStake.toString()).toBe(stake);
            if (params.expectedCachedManifestVersion)
                expect(
                    data.expectedCachedManifestVersion.value.toString(),
                ).toBe(params.expectedCachedManifestVersion);
            if (params.identityKey) {
                expect(transaction.identityKey.toStringDer()).toBe(
                    params.identityKey,
                );
                expect(
                    signed.sigMap.sigPair.some(
                        (pair) =>
                            hex(pair.pubKeyPrefix) ===
                            hex(identity.publicKey.toBytesRaw()),
                    ),
                ).toBe(true);
            }
            if (params.adminKey)
                expect(transaction.adminKey.toString()).toBe(
                    signer.publicKey.toString(),
                );
            if (params.throttles) {
                expect(Object.keys(data.configuration)).toEqual(["throttles"]);
                for (const [field, value] of Object.entries(throttleParams)) {
                    expect(data.configuration.throttles[field].toString()).toBe(
                        String(value),
                    );
                }
            }
        },
    );

    for (const [name, , params] of transactionCases) {
        it.each(["precheck", "receipt"])(
            `${name} preserves a CLPR %s error through the existing server mapper`,
            async function (phase) {
                requireMethod(name);
                await connect(
                    phase === "precheck"
                        ? [
                              {
                                  response: {
                                      nodeTransactionPrecheckCode:
                                          proto.ResponseCodeEnum
                                              .CLPR_NOT_ENABLED,
                                  },
                              },
                          ]
                        : [
                              { response: { nodeTransactionPrecheckCode: 0 } },
                              receipt(
                                  proto.ResponseCodeEnum
                                      .CLPR_AUTHORIZATION_FAILED,
                              ),
                          ],
                );
                const errorLog = vi
                    .spyOn(console, "error")
                    .mockImplementation(() => {});
                try {
                    const response = await rpc(name, { ...params, sessionId });
                    expect(response.error).toMatchObject({
                        code: -32001,
                        message: "Hedera Error",
                        data: {
                            status:
                                phase === "precheck"
                                    ? "CLPR_NOT_ENABLED"
                                    : "CLPR_AUTHORIZATION_FAILED",
                        },
                    });
                    expect(response.error.data.message).toContain(
                        response.error.data.status,
                    );
                } finally {
                    errorLog.mockRestore();
                }
            },
        );
    }

    it.each([
        signer.toStringDer(),
        convertToKeyListHex(new sdk.KeyList([signer.publicKey], 1)),
    ])(
        "createClprConnector accepts administrative key encoding %#",
        async function (adminKey) {
            const params = transactionCases.find(
                ([name]) => name === "createClprConnector",
            )[2];
            const { signed, response } = await submit("createClprConnector", {
                ...params,
                adminKey,
            });
            expect(response.result).toMatchObject({ status: "SUCCESS" });
            const key = decodeTransaction(signed).adminKey;
            expect(
                key instanceof sdk.KeyList
                    ? key.toArray()[0].toString()
                    : key.toString(),
            ).toBe(signer.publicKey.toString());
        },
    );

    it.each([
        { ...throttleParams, maxSyncBytes: "66559" },
        { ...throttleParams, maxGasPerMessage: "0" },
        { ...throttleParams, maxQueueDepth: undefined },
    ])(
        "updateClprLedgerConfiguration validates all throttles with the SDK factory %#",
        async function (throttles) {
            requireMethod("updateClprLedgerConfiguration");
            client = sdk.Client.forNetwork(
                { "127.0.0.1:1": "0.0.3" },
                { scheduleNetworkUpdate: false },
            );
            registry.setClient(client, sessionId);
            await expect(
                methods.updateClprLedgerConfiguration({ sessionId, throttles }),
            ).rejects.toThrow();
            expect(unaryRequests).not.toHaveBeenCalled();
        },
    );

    for (const [name, rpcName, makeResponse, proofField] of [
        [
            "getClprLedgerConfiguration",
            "getLedgerConfiguration",
            makeLedgerConfigurationResponse,
            "configurationStateProof",
        ],
        [
            "getClprEndpointManifest",
            "getEndpointManifest",
            makeEndpointManifestResponse,
            "manifestStateProof",
        ],
    ]) {
        it.each(["090a0b0c", ""])(
            `${name} maps typed fields to JSON and returns state proof '%s' with cost lookup and payment`,
            async function (proof) {
                requireMethod(name);
                const wireResponse = makeResponse();
                wireResponse[proofField] = Buffer.from(proof, "hex");
                if (wireResponse.configuration) {
                    wireResponse.configuration.throttles.maxGasPerMessage =
                        Long.MAX_UNSIGNED_VALUE;
                    wireResponse.configuration.throttles.maxSyncBytes =
                        Long.MAX_UNSIGNED_VALUE;
                } else {
                    wireResponse.manifest.version = Long.MAX_UNSIGNED_VALUE;
                }
                let received;
                const field = `clpr${rpcName[0].toUpperCase()}${rpcName.slice(
                    1,
                )}`;
                await connect([
                    {
                        response: {
                            [field]: {
                                header: {
                                    nodeTransactionPrecheckCode: 0,
                                    responseType:
                                        proto.ResponseType.COST_ANSWER,
                                    cost: 10,
                                },
                            },
                        },
                    },
                    {
                        call(request) {
                            received = request;
                            return { [field]: wireResponse };
                        },
                    },
                ]);
                const recovery = wireResponse.configuration == null;
                const response = await rpc(
                    name,
                    recovery
                        ? { sessionId, forManifestRecovery: true }
                        : { sessionId },
                );
                const result = response.result;
                expect(result).toBeDefined();
                expect(result[proofField]).toBe(proof);
                if (recovery)
                    expect(received[field].forManifestRecovery).toBe(true);
                expect(result.serviceAddress).toBe(vectors.clprServiceAddress);
                if (wireResponse.configuration) {
                    expect(result).toMatchObject({
                        protocolVersion: 1,
                        chainId: "hedera:testnet",
                        timestamp: "1700000000.123456789",
                        initialTrustAnchor: "01020304",
                        initialTrustAnchorId: "05060708",
                        throttles: {
                            ...throttleParams,
                            maxGasPerMessage: uint64Max,
                            maxLocalEndpoints: 2,
                            maxPeerEndpoints: 3,
                        },
                    });
                } else {
                    expect(result.version).toBe(uint64Max);
                    expect(result.endpoints).toEqual([
                        {
                            serviceEndpoint: {
                                ipAddress: "192.0.2.1",
                                port: 50211,
                            },
                            tlsCertificate: "01020304",
                            accountId: "ff00807f",
                        },
                        {
                            serviceEndpoint: {
                                ipAddress: "2001:db8::2",
                                port: 50212,
                            },
                            tlsCertificate: "05060708",
                            accountId: "aabbccdd",
                        },
                    ]);
                }
                expect(received[field].header.payment).not.toBeNull();
                const payment = proto.SignedTransaction.decode(
                    received[field].header.payment.signedTransactionBytes,
                );
                expect(Mocker.verifySignatures(payment)).toBe(true);
                expect(
                    proto.TransactionBody.decode(
                        payment.bodyBytes,
                    ).cryptoTransfer.transfers.accountAmounts[1].amount.toString(),
                ).toBe("11");
                expect(unaryRequests.mock.calls.map(([path]) => path)).toEqual([
                    `/proto.ClprService/${rpcName}`,
                    `/proto.ClprService/${rpcName}`,
                ]);
            },
        );

        it(`${name} accepts an explicit payment without a cost RPC`, async function () {
            const field = `clpr${rpcName[0].toUpperCase()}${rpcName.slice(1)}`;
            let payment;
            await connect([
                {
                    call(request) {
                        payment = proto.SignedTransaction.decode(
                            request[field].header.payment
                                .signedTransactionBytes,
                        );
                        return { [field]: makeResponse() };
                    },
                },
            ]);
            const result = await rpc(name, { sessionId, queryPayment: "7" });
            expect(result.result).toBeDefined();
            expect(unaryRequests).toHaveBeenCalledTimes(1);
            expect(Mocker.verifySignatures(payment)).toBe(true);
            expect(
                proto.TransactionBody.decode(
                    payment.bodyBytes,
                ).cryptoTransfer.transfers.accountAmounts[1].amount.toString(),
            ).toBe("7");
        });

        it(`${name} enforces maxQueryPayment before the answer RPC`, async function () {
            const field = `clpr${rpcName[0].toUpperCase()}${rpcName.slice(1)}`;
            await connect([
                {
                    response: {
                        [field]: {
                            header: {
                                nodeTransactionPrecheckCode: 0,
                                responseType: proto.ResponseType.COST_ANSWER,
                                cost: 10,
                            },
                        },
                    },
                },
            ]);
            await expect(
                methods[name]({ sessionId, maxQueryPayment: "10" }),
            ).rejects.toBeInstanceOf(sdk.MaxQueryPaymentExceeded);
            expect(unaryRequests).toHaveBeenCalledTimes(1);
        });

        it(`${name} requires a payment operator before any RPC`, async function () {
            await connect([], false);
            await expect(methods[name]({ sessionId })).rejects.toThrow(
                /operator/,
            );
            expect(unaryRequests).not.toHaveBeenCalled();
        });
    }
});

describe("CLPR mirror TCK adapter", function () {
    let client;
    let transport;

    beforeEach(function () {
        transport = new FakeHttpTransport();
        client = sdk.Client.forNetwork(
            { "127.0.0.1:1": "0.0.3" },
            { scheduleNetworkUpdate: false },
        );
        client.setMirrorNetwork(["mirror.example.com:443"]);
        client.setMirrorNodeHttpConfig({ transport });
        registry.setClient(client, sessionId);
    });

    afterEach(function () {
        registry.removeClient(sessionId);
        client.close();
    });

    for (const { id, method, params, http, expected } of mirror.cases) {
        it("shared fixture " + id, async function () {
            if (http) {
                transport.respond(
                    jsonResponse(http.response.status, http.response.body),
                );
            }
            const response = await rpc(method, { ...params, sessionId });
            expect(
                transport.requests.map((request) => {
                    const url = new URL(request.url);
                    return {
                        method: request.method,
                        target: url.pathname + url.search,
                    };
                }),
            ).toEqual(
                http ? [{ method: http.method, target: http.target }] : [],
            );
            if (expected.error) {
                expect(response.error).toMatchObject(expected.error);
            } else {
                expect(response.error).toBeUndefined();
                expect(response.result).toEqual(expected.result);
            }
        });
    }

    it("exposes both mirror methods through the JSON-RPC server without a payer", async function () {
        transport.respond(jsonResponse(200, { channels: [channelRow()] }));
        const result = await rpc("getMirrorNodeClprChannel", {
            sessionId,
            channelId: CHANNEL,
        });
        expect(result.error).toBeUndefined();
        expect(result.result).toEqual({
            channelId: CHANNEL,
            chainId: "eip155:1",
            status: "ACTIVE",
            verifierContractId: "1.2.456",
            verifierFingerprint: "33".repeat(32),
            trustAnchorId: "44".repeat(32),
            nextMessageId: uint64Max,
            ackedMessageId: "9007199254740993",
            receivedMessageId: "0",
            createdTimestamp: "1726874200.000000001",
            modifiedTimestamp: "1726874345.123456789",
        });
        expect(transport.requests[0].url).toContain(
            `/clpr/channels?channel.id=0x${CHANNEL}`,
        );

        const adminKey = new sdk.KeyList([signer.publicKey], 1);
        const encodedKey = hex(
            proto.Key.encode(adminKey._toProtobufKey()).finish(),
        );
        transport.respond(
            jsonResponse(200, {
                connectors: [
                    {
                        ...connectorRow(),
                        admin_key: {
                            _type: "ProtobufEncoded",
                            key: encodedKey,
                        },
                    },
                ],
            }),
        );
        const connector = await rpc("getMirrorNodeClprConnector", {
            sessionId,
            channelId: CHANNEL,
            connectorId: CONNECTOR,
        });
        expect(connector.error).toBeUndefined();
        expect(connector.result).toEqual({
            channelId: CHANNEL,
            connectorId: CONNECTOR,
            connectorContractId: "1.2.789",
            adminKey: { _type: "ProtobufEncoded", key: encodedKey },
            lockedStake: stake,
            inFlightMessageCount: uint64Max,
            slashCount: "0",
            createdTimestamp: "1726874345.123456789",
        });
        expect(transport.requests[1].url).toContain(
            `/clpr/channels/0x${CHANNEL}/connectors?connector.id=0x${CONNECTOR}`,
        );
    });

    it("returns null for mirror contract IDs and Channel bytes left null", async function () {
        transport.respond(
            jsonResponse(200, {
                channels: [
                    {
                        ...channelRow(),
                        verifier_contract_id: null,
                        verifier_fingerprint: null,
                        trust_anchor_id: null,
                    },
                ],
            }),
        );
        const channel = await rpc("getMirrorNodeClprChannel", {
            sessionId,
            channelId: CHANNEL,
        });
        expect(channel.result).toMatchObject({
            verifierContractId: null,
            verifierFingerprint: null,
            trustAnchorId: null,
        });

        transport.respond(
            jsonResponse(200, {
                connectors: [
                    { ...connectorRow(), connector_contract_id: null },
                ],
            }),
        );
        const connector = await rpc("getMirrorNodeClprConnector", {
            sessionId,
            channelId: CHANNEL,
            connectorId: CONNECTOR,
        });
        expect(connector.result.connectorContractId).toBeNull();
    });

    it.each([
        ["getMirrorNodeClprChannel", {}],
        ["getMirrorNodeClprChannel", { channelId: "11" }],
        ["getMirrorNodeClprConnector", { channelId: CHANNEL }],
        ["getMirrorNodeClprConnector", { connectorId: CONNECTOR }],
        [
            "getMirrorNodeClprConnector",
            { channelId: CHANNEL, connectorId: "zz" },
        ],
    ])(
        "%s rejects missing or invalid IDs before HTTP",
        async function (name, params) {
            const result = await rpc(name, { sessionId, ...params });
            expect(result.error).toBeDefined();
            expect(transport.requests).toHaveLength(0);
        },
    );

    it("preserves not-found and malformed-response failures instead of emitting empty models", async function () {
        transport.respond(jsonResponse(200, { channels: [] }));
        await expect(
            methods.getMirrorNodeClprChannel({ sessionId, channelId: CHANNEL }),
        ).rejects.toBeInstanceOf(sdk.MirrorNodeStatusError);
        transport.respond(
            jsonResponse(200, { connectors: [connectorRow(), connectorRow()] }),
        );
        await expect(
            methods.getMirrorNodeClprConnector({
                sessionId,
                channelId: CHANNEL,
                connectorId: CONNECTOR,
            }),
        ).rejects.toThrow(/multiple connectors/);
    });
});

describe("CLPR lifecycle example fee cap", function () {
    const ENV = "CLPR_MAX_TRANSACTION_FEE_TINYBARS";

    function capAfter(value) {
        vi.stubEnv(ENV, value);
        const client = sdk.Client.forNetwork(
            {},
            { scheduleNetworkUpdate: false },
        );
        try {
            applyMaxTransactionFee(client);
            return client.defaultMaxTransactionFee;
        } finally {
            client.close();
        }
    }

    afterEach(function () {
        vi.unstubAllEnvs();
    });

    it.each([undefined, ""])(
        "keeps the SDK default cap when unset (%j)",
        function (value) {
            const client = sdk.Client.forNetwork(
                {},
                { scheduleNetworkUpdate: false },
            );
            const expected = client.defaultMaxTransactionFee;
            client.close();
            expect(capAfter(value)).toEqual(expected);
        },
    );

    it.each(["-1", "0", "1.5", "1e8", "9223372036854775808"])(
        "rejects an invalid spending cap %s before sending a transaction",
        function (value) {
            expect(() => capAfter(value)).toThrow(new RegExp(ENV));
        },
    );

    it("preserves a user-supplied cap beyond number precision", function () {
        expect(capAfter("9007199254740993").toTinybars().toString()).toBe(
            "9007199254740993",
        );
    });
});
