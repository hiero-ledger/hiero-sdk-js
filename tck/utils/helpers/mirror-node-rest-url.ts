import {
    Client,
    HttpRequest,
    HttpResponse,
    HttpTransport,
    NodeHttpTransport,
} from "@hiero-ledger/sdk";

import { invalidParamError } from "../invalid-param-error";

/** The path prefix of every mirror node REST URL the SDK builds. */
const API_PREFIX = "/api/v1";

/**
 * Validates the TCK `setup` parameter `mirrorNodeRestUrl` and returns it
 * without trailing slashes. `setup` calls this before it creates a client,
 * so a rejected value leaves nothing open.
 */
export const parseMirrorNodeRestUrl = (value: unknown): string => {
    if (typeof value !== "string") {
        return invalidParamError("mirrorNodeRestUrl must be a string");
    }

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
 * Sends every request to `baseUrl` instead of the base URL the SDK resolved,
 * and changes nothing else.
 *
 * The SDK resolves its own base URL (a fixed port per endpoint family on a
 * local network, the scheme from the port elsewhere), so an injected
 * transport is the only public way to reach an arbitrary URL. This one
 * delegates to `NodeHttpTransport`, the transport a Node client builds by
 * default. Retry, `Retry-After`, deadlines and pagination stay in the SDK
 * above it; redirects, body limits and default headers stay in
 * `NodeHttpTransport` below it.
 */
class MirrorNodeRestUrlTransport extends HttpTransport {
    constructor(
        private readonly baseUrl: string,
        private readonly inner: HttpTransport,
    ) {
        super();
    }

    roundTrip(
        request: HttpRequest,
        signal?: AbortSignal,
    ): Promise<HttpResponse> {
        return this.inner.roundTrip(
            new HttpRequest({
                method: request.method,
                url: this.rebase(request.url),
                body: request.body,
                contentType: request.contentType,
                headers: { ...request.headers },
                deadline: request.deadline,
            }),
            signal,
        );
    }

    close(closeTimeout?: number): void | Promise<void> {
        return this.inner.close(closeTimeout);
    }

    /** Keeps the path after `/api/v1` and the query, and swaps the rest. */
    private rebase(requestUrl: string): string {
        const url = new URL(requestUrl);
        const prefixAt = url.pathname.indexOf(API_PREFIX);
        const path =
            prefixAt === -1
                ? url.pathname
                : url.pathname.slice(prefixAt + API_PREFIX.length);

        return `${this.baseUrl}${path}${url.search}`;
    }
}

/**
 * Transports this server injected, by client. The SDK never closes an
 * injected transport, so `closeMirrorNodeRestUrl` has to.
 */
const injectedTransports = new WeakMap<Client, HttpTransport>();

/**
 * Routes every mirror REST call `client` makes to `baseUrl`, a value
 * returned by `parseMirrorNodeRestUrl`. Replaces, and closes, a transport
 * injected into the same client earlier.
 */
export const applyMirrorNodeRestUrl = (
    client: Client,
    baseUrl: string,
): void => {
    const config = client.getMirrorNodeHttpConfig();
    const transport = new MirrorNodeRestUrlTransport(
        baseUrl,
        NodeHttpTransport.create(config.transportConfiguration),
    );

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
