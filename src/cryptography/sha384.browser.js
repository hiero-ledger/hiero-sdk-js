// SPDX-License-Identifier: Apache-2.0

/**
 * @param {Uint8Array<ArrayBuffer>} data
 * @returns {Promise<Uint8Array>}
 */
export async function digest(data) {
    // https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest
    // This runs in browser pages and also in Web Workers, Service Workers and other runtimes that
    // load the browser build, where `window` is not defined, so use `globalThis`. The crypto object
    // is only available in a secure context.
    const input =
        data.buffer instanceof ArrayBuffer ? data : new Uint8Array(data);
    return new Uint8Array(
        // eslint-disable-next-line n/no-unsupported-features/node-builtins
        await globalThis.crypto.subtle.digest("SHA-384", input),
    );
}
