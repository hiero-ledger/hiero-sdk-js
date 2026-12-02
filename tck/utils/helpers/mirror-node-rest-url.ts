import {
    Client,
    HttpRequest,
    HttpResponse,
    HttpTransport,
    NodeHttpTransport,
} from "@hiero-ledger/sdk";

import { invalidParamError } from "../invalid-param-error";

const API_PREFIX = "/api/v1";

/**
 * Transports this server injected, by the client they were injected into.
 * The SDK never closes an injected transport, so `closeMirrorNodeRestUrl`
 * has to.
 */
const injectedTransports = new WeakMap<Client, HttpTransport>();

const parseBaseUrl = (value: string): string => {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return invalidParamError(
            `mirrorNodeRestUrl must be an absolute URL, got "${value}"`,
        );
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
        return invalidParamError(
            `mirrorNodeRestUrl must use http or https, got "${value}"`,
        );
    }
    if (url.search !== "" || url.hash !== "") {
        return invalidParamError(
            `mirrorNodeRestUrl must not carry a query or fragment, got "${value}"`,
        );
    }
    return value.replace(/\/+$/, "");
};

/**
 * Routes every mirror REST call the client makes to `baseUrl`, per the TCK
 * `setup` parameter `mirrorNodeRestUrl`.
 *
 * The SDK resolves its own base URL (port mapping on a local network, scheme
 * from the port elsewhere), so the only public seam that reaches an
 * arbitrary URL is an injected transport. This one wraps the SDK's own
 * `NodeHttpTransport`, the transport a Node client builds by default, and
 * only swaps the base URL. Retry, `Retry-After`, deadlines and pagination
 * stay in the SDK above the transport; redirects, body limits and the
 * `x-user-agent` header stay in the default transport below it.
 */
export const applyMirrorNodeRestUrl = (
    client: Client,
    mirrorNodeRestUrl: string,
): void => {
    const baseUrl = parseBaseUrl(mirrorNodeRestUrl);
    const config = client.getMirrorNodeHttpConfig();
    const inner = NodeHttpTransport.create(config.transportConfiguration);

    const transport = {
        roundTrip(
            request: HttpRequest,
            signal: AbortSignal,
        ): Promise<HttpResponse> {
            const url = new URL(request.url);
            const prefixAt = url.pathname.indexOf(API_PREFIX);
            const path =
                prefixAt === -1
                    ? url.pathname
                    : url.pathname.slice(prefixAt + API_PREFIX.length);

            return inner.roundTrip(
                new HttpRequest({
                    method: request.method,
                    url: `${baseUrl}${path}${url.search}`,
                    body: request.body,
                    contentType: request.contentType,
                    headers: { ...request.headers },
                    deadline: request.deadline,
                }),
                signal,
            );
        },
        close: (closeTimeout?: number) => inner.close(closeTimeout),
    } as HttpTransport;

    closeMirrorNodeRestUrl(client);
    client.setMirrorNodeHttpConfig({ ...config, transport });
    injectedTransports.set(client, transport);
};

/** Closes the transport `applyMirrorNodeRestUrl` injected, if any. */
export const closeMirrorNodeRestUrl = (client: Client | undefined): void => {
    if (client == null) {
        return;
    }
    const transport = injectedTransports.get(client);
    if (transport != null) {
        injectedTransports.delete(client);
        void transport.close();
    }
};
