// SPDX-License-Identifier: Apache-2.0

import { createRequire } from "node:module";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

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
const { setup, reset } = tckRequire("./methods/sdk.ts").default;
const { getMirrorNodeAccountBalance } = tckRequire("./methods/account.ts");

const operator = {
    operatorAccountId: "0.0.2",
    operatorPrivateKey: sdk.PrivateKey.generateED25519().toStringDer(),
};
const localNetwork = {
    nodeIp: "127.0.0.1:50211",
    nodeAccountId: "0.0.3",
    mirrorNetworkIp: "127.0.0.1:5600",
};
const sessionId = "mirror-node-rest-url";

/** Starts a mirror REST stand-in that answers every request with a balance. */
async function startMirror() {
    const requests = [];
    const server = createServer((request, response) => {
        requests.push(`${request.method} ${request.url}`);
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
            JSON.stringify({
                timestamp: "1700000000.000000000",
                balances: [{ account: "0.0.1001", balance: 4200, tokens: [] }],
                links: { next: null },
            }),
        );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    return {
        requests,
        baseUrl: `http://127.0.0.1:${port}/api/v1`,
        stop: () => {
            server.closeAllConnections();
            return new Promise((resolve) => server.close(resolve));
        },
    };
}

const injectedTransport = (id) =>
    registry.getClient(id).getMirrorNodeHttpConfig().transport;

/** Resolves with the code a round trip through `transport` fails with. */
const roundTripErrorCode = (transport) =>
    transport
        .roundTrip(
            new sdk.HttpRequest({
                method: "GET",
                url: "http://127.0.0.1:9/api/v1/balances",
            }),
        )
        .then(
            () => "no error",
            (error) => error.code,
        );

describe("TCK setup mirrorNodeRestUrl", function () {
    let mirror;

    beforeEach(async function () {
        mirror = await startMirror();
    });

    afterEach(async function () {
        vi.restoreAllMocks();
        reset({ sessionId });
        reset({});
        await mirror.stop();
    });

    it.each([
        ["testnet", {}],
        ["a local network", localNetwork],
    ])(
        "sends mirror REST calls to the URL as given on %s",
        async function (_name, network) {
            setup({
                ...operator,
                ...network,
                mirrorNodeRestUrl: mirror.baseUrl,
                sessionId,
            });

            const result = await getMirrorNodeAccountBalance({
                accountId: "0.0.1001",
                sessionId,
            });

            expect(result.hbars).to.equal("4200");
            expect(mirror.requests).to.deep.equal([
                "GET /api/v1/balances?account.id=0.0.1001",
            ]);
        },
    );

    it("accepts a trailing slash on the URL", async function () {
        setup({
            ...operator,
            mirrorNodeRestUrl: `${mirror.baseUrl}/`,
            sessionId,
        });

        await getMirrorNodeAccountBalance({ accountId: "0.0.1001", sessionId });

        expect(mirror.requests).to.deep.equal([
            "GET /api/v1/balances?account.id=0.0.1001",
        ]);
    });

    it.each([
        ["a relative URL", "/api/v1"],
        ["a non-HTTP scheme", "ftp://127.0.0.1/api/v1"],
        ["a query", "http://127.0.0.1:5551/api/v1?a=b"],
        ["a non-string", 42],
    ])(
        "fails setup for %s before creating a client",
        function (_name, mirrorNodeRestUrl) {
            const forTestnet = vi.spyOn(sdk.Client, "forTestnet");

            expect(() =>
                setup({ ...operator, mirrorNodeRestUrl, sessionId }),
            ).to.throw(/invalid parameters: mirrorNodeRestUrl/);
            expect(forTestnet).not.toHaveBeenCalled();
            expect(registry.hasClient(sessionId)).to.equal(false);
        },
    );

    it("closes the injected transport on reset", async function () {
        setup({ ...operator, mirrorNodeRestUrl: mirror.baseUrl, sessionId });
        const transport = injectedTransport(sessionId);

        reset({ sessionId });

        expect(await roundTripErrorCode(transport)).to.equal(
            sdk.HttpTransportErrorCode.CLIENT_CLOSED_ERROR,
        );
    });

    it("closes the transport of a client that setup without a sessionId replaces", async function () {
        setup({ ...operator, mirrorNodeRestUrl: mirror.baseUrl });
        const replaced = injectedTransport(undefined);

        setup({ ...operator, mirrorNodeRestUrl: mirror.baseUrl });

        expect(injectedTransport(undefined)).not.to.equal(replaced);
        expect(await roundTripErrorCode(replaced)).to.equal(
            sdk.HttpTransportErrorCode.CLIENT_CLOSED_ERROR,
        );
    });

    it("re-points an existing session and closes its previous transport", async function () {
        const other = await startMirror();
        try {
            setup({ ...operator, mirrorNodeRestUrl: other.baseUrl, sessionId });
            const previous = injectedTransport(sessionId);

            setup({
                ...operator,
                mirrorNodeRestUrl: mirror.baseUrl,
                sessionId,
            });
            await getMirrorNodeAccountBalance({
                accountId: "0.0.1001",
                sessionId,
            });

            expect(other.requests).to.deep.equal([]);
            expect(mirror.requests).to.have.length(1);
            expect(await roundTripErrorCode(previous)).to.equal(
                sdk.HttpTransportErrorCode.CLIENT_CLOSED_ERROR,
            );
        } finally {
            await other.stop();
        }
    });
});
