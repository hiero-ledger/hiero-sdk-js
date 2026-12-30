import { Client, AccountId } from "@hiero-ledger/sdk";
import { version as SDK_VERSION } from "@hiero-ledger/sdk/package.json";

import { sdk } from "../sdk_data";
import { SdkResponse } from "../response/sdk";
import { SdkSetupParams } from "../params/sdk";
import {
    applyMirrorNodeRestUrl,
    closeMirrorNodeRestUrl,
    parseMirrorNodeRestUrl,
} from "../utils/helpers/mirror-node-rest-url";

/**
 * Setup parameters with sessionId for reset operation
 */
interface ResetParams {
    readonly sessionId?: string;
}

/**
 * Parameters for updating the operator on an existing client
 */
interface SetOperatorParams {
    readonly operatorAccountId: string;
    readonly operatorPrivateKey: string;
    readonly sessionId?: string;
}

/**
 * Parameters for probing a single node's health
 */
interface PingParams {
    readonly nodeAccountId: string;
    readonly sessionId?: string;
}

export default {
    /**
     * Reports the SDK name and version under test, read from the installed
     * @hiero-ledger/sdk package. Lets TCK runs record which SDK build served
     * them (see hiero-ledger/hiero-sdk-tck#663).
     *
     * @returns The SDK name and version, e.g. "hiero-sdk-js 2.84.0"
     */
    version: (): string => `hiero-sdk-js ${SDK_VERSION}`,

    /**
     * Sets up a Hedera client for a test session.
     * Supports concurrent test execution by creating isolated client instances per session.
     *
     * @param params - Setup parameters including optional sessionId
     * @returns Response indicating success or failure
     */
    setup: ({
        operatorAccountId,
        operatorPrivateKey,
        nodeIp,
        nodeAccountId,
        mirrorNetworkIp,
        mirrorNodeRestUrl,
        sessionId,
    }: SdkSetupParams): SdkResponse => {
        if (!operatorAccountId || !operatorPrivateKey) {
            throw new Error(
                "Operator credentials missing: operatorAccountId/operatorPrivateKey",
            );
        }

        // Validate before any client exists, so a rejected setup leaves
        // nothing open.
        const mirrorRestBaseUrl =
            mirrorNodeRestUrl != null
                ? parseMirrorNodeRestUrl(mirrorNodeRestUrl)
                : null;

        // Reuse existing client for this session (do not mutate operator here)
        if (sessionId && sdk.hasClient(sessionId)) {
            if (mirrorRestBaseUrl != null) {
                applyMirrorNodeRestUrl(
                    sdk.getClient(sessionId),
                    mirrorRestBaseUrl,
                );
            }
            return {
                message: `Client already set up for session: ${sessionId}`,
                status: "SUCCESS",
            };
        }

        let client: Client;

        if (nodeIp && nodeAccountId && mirrorNetworkIp) {
            const node = { [nodeIp]: AccountId.fromString(nodeAccountId) };
            client = Client.forNetwork(node);
            // Set mirror network for custom network configuration
            client.setMirrorNetwork([mirrorNetworkIp]);
        } else {
            client = Client.forTestnet();
            // Explicitly set mirror network to ensure it's configured for AddressBookQuery
            // This matches the pattern used in integration tests
            client.setMirrorNetwork("testnet");
        }

        client.setOperator(operatorAccountId, operatorPrivateKey);
        client.setRequestTimeout(30000);

        if (mirrorRestBaseUrl != null) {
            applyMirrorNodeRestUrl(client, mirrorRestBaseUrl);
        }

        // Without a sessionId, setClient replaces the previous client, so its
        // injected transport has to be closed here.
        if (sdk.hasClient(sessionId)) {
            closeMirrorNodeRestUrl(sdk.getClient(sessionId));
        }
        sdk.setClient(client, sessionId);

        const sessionInfo = sessionId ? ` for session: ${sessionId}` : "";

        return {
            message: `Successfully setup client${sessionInfo}. Active sessions: ${sdk.getActiveSessionCount()}`,
            status: "SUCCESS",
        };
    },

    /**
     * Updates the operator on an existing client for a session.
     * Use this to switch payers within the same session without recreating the client.
     */
    setOperator: ({
        operatorAccountId,
        operatorPrivateKey,
        sessionId,
    }: SetOperatorParams): SdkResponse => {
        if (!operatorAccountId || !operatorPrivateKey) {
            throw new Error(
                "Operator credentials missing: operatorAccountId/operatorPrivateKey",
            );
        }
        const client = sdk.getClient(sessionId);
        client.setOperator(operatorAccountId, operatorPrivateKey);

        return {
            message: `Operator updated ${
                sessionId ? `for session: ${sessionId}` : "for default client"
            }`,
            status: "SUCCESS",
        };
    },

    /**
     * Probes the health of a single node in the session client's network via
     * Client.ping(). A failed probe rejects, and the server's error
     * middleware reports it as a JSON-RPC error object per the TCK
     * ClientPing specification — a result is only returned on success.
     */
    ping: async ({
        nodeAccountId,
        sessionId,
    }: PingParams): Promise<SdkResponse> => {
        if (!nodeAccountId) {
            throw new Error("nodeAccountId is required");
        }

        await sdk.getClient(sessionId).ping(nodeAccountId);

        return {
            message: `Successfully pinged node ${nodeAccountId}.`,
            status: "SUCCESS",
        };
    },

    /**
     * Probes every node in the session client's network via
     * Client.pingAll(): sequential, all-or-nothing — the first failing node
     * rejects with no partial result, per the TCK ClientPing specification.
     */
    pingAll: async ({ sessionId }: ResetParams = {}): Promise<SdkResponse> => {
        await sdk.getClient(sessionId).pingAll();

        return {
            message: "Successfully pinged all nodes.",
            status: "SUCCESS",
        };
    },

    /**
     * Resets (closes and removes) a Hedera client for a test session.
     * Supports concurrent test execution by cleaning up session-specific clients.
     *
     * @param params - Reset parameters including optional sessionId
     * @returns Response indicating success or failure
     */
    reset: ({ sessionId }: ResetParams = {}): SdkResponse => {
        // Client.close() never closes an injected transport.
        if (sdk.hasClient(sessionId)) {
            closeMirrorNodeRestUrl(sdk.getClient(sessionId));
        }
        sdk.removeClient(sessionId);

        const sessionInfo = sessionId ? ` for session: ${sessionId}` : "";
        return {
            message: `Successfully reset client${sessionInfo}. Active sessions: ${sdk.getActiveSessionCount()}`,
            status: "SUCCESS",
        };
    },
};
