import { digest } from "../../../src/cryptography/sha384.browser.js";

describe("sha384 (browser)", function () {
    const input = new TextEncoder().encode("hello world");

    it("digest does not depend on `window`, which Web and Service Workers lack", async function () {
        const hadWindow = Object.prototype.hasOwnProperty.call(
            globalThis,
            "window",
        );
        const originalWindow = globalThis.window;
        // @ts-ignore
        delete globalThis.window;

        try {
            const result = await digest(input);
            expect(result).to.be.instanceOf(Uint8Array);
            expect(result.length).to.equal(48);
            const hexStr = Array.from(result)
                .map((b) => b.toString(16).padStart(2, "0"))
                .join("");
            expect(hexStr).to.equal(
                "fdbd8e75a67f29f701a4e040385e2e23986303ea10239211af907fcbb83578b3e417cb71ce646efd0819dd8c088de1bd",
            );
        } finally {
            if (hadWindow) {
                globalThis.window = originalWindow;
            }
        }
    });
});
