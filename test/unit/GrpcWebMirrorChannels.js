import GrpcWebFrameParser, {
    TRAILER_FLAG,
    parseGrpcWebTrailers,
} from "../../src/channel/GrpcWebFrameParser.js";
import WebMirrorChannel from "../../src/channel/WebMirrorChannel.js";
import NativeMirrorChannel, {
    Base64StreamDecoder,
} from "../../src/channel/NativeMirrorChannel.js";

/**
 * @param {number} type
 * @param {Uint8Array} payload
 * @returns {Uint8Array}
 */
function frame(type, payload) {
    const out = new Uint8Array(5 + payload.length);
    out[0] = type;
    new DataView(out.buffer).setUint32(1, payload.length);
    out.set(payload, 5);
    return out;
}

/**
 * @param {string} text
 * @returns {Uint8Array}
 */
function ascii(text) {
    return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

/**
 * `btoa` rather than `Buffer`, which does not exist in the browser run.
 *
 * @param {ArrayLike<number>} bytes
 * @returns {string}
 */
function b64(bytes) {
    return btoa(String.fromCharCode(...bytes));
}

describe("GrpcWebFrameParser", function () {
    it("parses a single frame in one chunk", function () {
        const parser = new GrpcWebFrameParser();
        const payload = Uint8Array.from([1, 2, 3]);

        const frames = parser.feed(frame(0, payload));

        expect(frames).to.have.length(1);
        expect(frames[0].type).to.equal(0);
        expect([...frames[0].data]).to.deep.equal([1, 2, 3]);
    });

    it("parses multiple frames in one chunk", function () {
        const parser = new GrpcWebFrameParser();
        const chunk = new Uint8Array([
            ...frame(0, Uint8Array.from([1])),
            ...frame(TRAILER_FLAG, ascii("grpc-status: 0\r\n")),
        ]);

        const frames = parser.feed(chunk);

        expect(frames).to.have.length(2);
        expect(frames[0].type).to.equal(0);
        expect(frames[1].type).to.equal(TRAILER_FLAG);
    });

    it("buffers frames split across chunks, including inside the header", function () {
        const parser = new GrpcWebFrameParser();
        const whole = frame(0, Uint8Array.from([9, 8, 7, 6]));

        expect(parser.feed(whole.slice(0, 3))).to.have.length(0);
        expect(parser.feed(whole.slice(3, 7))).to.have.length(0);

        const frames = parser.feed(whole.slice(7));
        expect(frames).to.have.length(1);
        expect([...frames[0].data]).to.deep.equal([9, 8, 7, 6]);
    });

    it("parses trailers with status and message", function () {
        expect(
            parseGrpcWebTrailers(ascii("grpc-status: 5\r\ngrpc-message: nope")),
        ).to.deep.equal({ code: 5, details: "nope" });

        expect(parseGrpcWebTrailers(ascii("grpc-status: 0\r\n")).code).to.equal(
            0,
        );
    });

    it("returns UNKNOWN for trailers without grpc-status", function () {
        expect(parseGrpcWebTrailers(ascii("some-header: x\r\n")).code).to.equal(
            2,
        );
    });

    it("decodes valid percent-encoded grpc-message trailers", function () {
        expect(
            parseGrpcWebTrailers(
                ascii("grpc-status: 13\r\ngrpc-message: hello%20world%21\r\n"),
            ),
        ).to.deep.equal({ code: 13, details: "hello world!" });
    });

    it("preserves status and raw grpc-message on malformed percent-encoding", function () {
        expect(
            parseGrpcWebTrailers(
                ascii("grpc-status: 13\r\ngrpc-message: 100%zz error\r\n"),
            ),
        ).to.deep.equal({ code: 13, details: "100%zz error" });
    });
});

describe("Base64StreamDecoder", function () {
    it("decodes base64 split at arbitrary boundaries", function () {
        const decoder = new Base64StreamDecoder();
        const encoded = b64([1, 2, 3, 4, 5, 6]);

        const out = [
            ...decoder.feed(encoded.slice(0, 3)),
            ...decoder.feed(encoded.slice(3)),
        ];

        expect(out).to.deep.equal([1, 2, 3, 4, 5, 6]);
    });

    it("decodes independently padded segments mid-stream", function () {
        const decoder = new Base64StreamDecoder();
        // two frames base64-encoded separately, as proxies may do
        const encoded = b64([1, 2, 3, 4, 5]) + b64([6, 7]);

        expect([...decoder.feed(encoded)]).to.deep.equal([1, 2, 3, 4, 5, 6, 7]);
    });

    it("holds back a padded group until all padding characters arrive", function () {
        const decoder = new Base64StreamDecoder();
        // "QUJDAQ==" — while only one of the two '=' has arrived the
        // group must not be decoded: strict decoders (React Native's
        // base64 polyfill) throw on partial padding
        const encoded = b64([65, 66, 67, 1]);
        expect(encoded.endsWith("==")).to.equal(true);

        expect(decoder.feed(encoded.slice(0, -1))).to.have.length(0);
        expect([...decoder.feed(encoded.slice(-1))]).to.deep.equal([
            65, 66, 67, 1,
        ]);
    });

    it("decodes '=='-padded segments split at every boundary", function () {
        const encoded = b64([65, 66, 67, 1]) + b64([6, 7]);

        for (let split = 0; split <= encoded.length; split += 1) {
            const decoder = new Base64StreamDecoder();
            const out = [
                ...decoder.feed(encoded.slice(0, split)),
                ...decoder.feed(encoded.slice(split)),
            ];
            expect(out).to.deep.equal([65, 66, 67, 1, 6, 7]);
        }
    });
});

describe("WebMirrorChannel", function () {
    afterEach(function () {
        vi.unstubAllGlobals();
    });

    /**
     * @param {Uint8Array[]} chunks
     */
    function stubFetchStreaming(chunks) {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(
                new Response(
                    new ReadableStream({
                        start(controller) {
                            for (const chunk of chunks) {
                                controller.enqueue(chunk);
                            }
                            controller.close();
                        },
                    }),
                ),
            ),
        );
    }

    it("delivers messages and calls end on grpc-status 0", async function () {
        stubFetchStreaming([
            frame(0, Uint8Array.from([1, 2])),
            frame(0, Uint8Array.from([3])),
            frame(TRAILER_FLAG, ascii("grpc-status: 0\r\n")),
        ]);

        const channel = new WebMirrorChannel("mirror.example.com:443");
        const received = [];

        await new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                (data) => received.push([...data]),
                reject,
                resolve,
            );
        });

        expect(received).to.deep.equal([[1, 2], [3]]);
    });

    it("reports non-zero trailer status as a MirrorError", async function () {
        stubFetchStreaming([
            frame(TRAILER_FLAG, ascii("grpc-status: 5\r\ngrpc-message: gone")),
        ]);

        const channel = new WebMirrorChannel("mirror.example.com:443");

        const err = await new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        expect(err).to.deep.equal({ code: 5, details: "gone" });
    });

    it("reports a retryable UNAVAILABLE when the stream ends without trailers", async function () {
        stubFetchStreaming([frame(0, Uint8Array.from([1]))]);

        const channel = new WebMirrorChannel("mirror.example.com:443");

        const err = await new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        expect(err.code).to.equal(14);
    });
});

describe("NativeMirrorChannel", function () {
    class FakeXMLHttpRequest {
        static instances = [];

        constructor() {
            FakeXMLHttpRequest.instances.push(this);
            this.responseText = "";
            this.headers = {};
            this.status = 200;
            this.responseHeaders = {};
        }

        getResponseHeader(name) {
            return this.responseHeaders[name.toLowerCase()] ?? null;
        }

        open(method, url) {
            this.method = method;
            this.url = url;
        }

        setRequestHeader(name, value) {
            this.headers[name] = value;
        }

        send(body) {
            this.body = body;
        }

        abort() {
            this.aborted = true;
        }

        /** test helper: stream a chunk of base64 text to the channel */
        push(text) {
            this.responseText += text;
            this.onprogress();
        }
    }

    beforeEach(function () {
        FakeXMLHttpRequest.instances = [];
        vi.stubGlobal("XMLHttpRequest", FakeXMLHttpRequest);
    });

    afterEach(function () {
        vi.unstubAllGlobals();
    });

    it("decodes streamed base64 frames and calls end on grpc-status 0", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");
        const received = [];

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                (data) => received.push([...data]),
                reject,
                resolve,
            );
        });

        const xhr = FakeXMLHttpRequest.instances[0];
        expect(xhr.method).to.equal("POST");
        expect(xhr.url).to.include(
            "/com.hedera.mirror.api.proto.ConsensusService/subscribeTopic",
        );

        const message = b64(frame(0, Uint8Array.from([7, 8, 9])));
        const trailers = b64(frame(TRAILER_FLAG, ascii("grpc-status: 0\r\n")));

        // stream in awkwardly split chunks
        xhr.push(message.slice(0, 5));
        xhr.push(message.slice(5) + trailers);
        xhr.onload();

        await done;
        expect(received).to.deep.equal([[7, 8, 9]]);
    });

    it("reports a retryable UNAVAILABLE when the stream ends without trailers", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        FakeXMLHttpRequest.instances[0].onload();

        const err = await done;
        expect(err.code).to.equal(14);
    });

    it("fails fast with the header grpc-status when the proxy rejects the request", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        // e.g. the public mirror endpoints answer gRPC-Web requests with
        // 415 + grpc-status headers and a plain-text (non-base64) body
        const xhr = FakeXMLHttpRequest.instances[0];
        xhr.status = 415;
        xhr.responseHeaders["grpc-status"] = "13";
        xhr.responseHeaders["grpc-message"] = "Content-Type not supported";
        xhr.push("Content-Type 'application/grpc-web-text' is not supported");

        const err = await done;
        expect(err).to.deep.equal({
            code: 13,
            details: "Content-Type not supported",
        });
        expect(xhr.aborted).to.equal(true);
    });

    it("close() aborts every open request", function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");

        for (let i = 0; i < 2; i++) {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                () => {},
                () => {},
            );
        }

        channel.close();

        expect(FakeXMLHttpRequest.instances).to.have.length(2);
        for (const xhr of FakeXMLHttpRequest.instances) {
            expect(xhr.aborted).to.equal(true);
        }
    });

    it("ignores frames that arrive after the trailers", function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");
        const received = [];
        let ends = 0;

        channel.makeServerStreamRequest(
            "ConsensusService",
            "subscribeTopic",
            new Uint8Array([0]),
            (data) => received.push([...data]),
            (err) => {
                throw err;
            },
            () => ends++,
        );

        const trailers = frame(TRAILER_FLAG, ascii("grpc-status: 0\r\n"));
        const message = frame(0, Uint8Array.from([7, 8, 9]));
        const chunk = new Uint8Array(trailers.length + message.length);
        chunk.set(trailers);
        chunk.set(message, trailers.length);

        // trailers and a data frame in one chunk, so both are handled
        // in the same pass
        FakeXMLHttpRequest.instances[0].push(b64(chunk));

        expect(ends).to.equal(1);
        expect(received).to.deep.equal([]);
    });

    it("reports a non-zero trailer status as a MirrorError", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        FakeXMLHttpRequest.instances[0].push(
            b64(
                frame(
                    TRAILER_FLAG,
                    ascii("grpc-status: 5\r\ngrpc-message: not found\r\n"),
                ),
            ),
        );

        const err = await done;
        expect(err).to.deep.equal({ code: 5, details: "not found" });
    });

    it("fails the stream and aborts the request when handling a chunk throws", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");
        const boom = new Error("boom");

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {
                    throw boom;
                },
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        const xhr = FakeXMLHttpRequest.instances[0];
        xhr.push(b64(frame(0, Uint8Array.from([7, 8, 9]))));

        const err = await done;
        expect(err).to.equal(boom);
        expect(xhr.aborted).to.equal(true);
    });

    it("reports a retryable UNAVAILABLE on a transport error", async function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");

        const done = new Promise((resolve, reject) => {
            channel.makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                resolve,
                () => reject(new Error("should not end cleanly")),
            );
        });

        FakeXMLHttpRequest.instances[0].onerror();

        const err = await done;
        expect(err).to.deep.equal({ code: 14, details: "transport error" });
    });

    it("the returned cancel function aborts the request and stops delivery", function () {
        const channel = new NativeMirrorChannel("mirror.example.com:443");
        const received = [];

        const cancel = channel.makeServerStreamRequest(
            "ConsensusService",
            "subscribeTopic",
            new Uint8Array([0]),
            (data) => received.push([...data]),
            () => {},
            () => {},
        );

        const xhr = FakeXMLHttpRequest.instances[0];
        cancel();
        xhr.push(b64(frame(0, Uint8Array.from([7, 8, 9]))));

        expect(xhr.aborted).to.equal(true);
        expect(received).to.deep.equal([]);
    });

    it("uses an address that already has an http:// or https:// scheme as is", function () {
        for (const address of [
            "https://mirror.example.com",
            "http://localhost:8080",
        ]) {
            new NativeMirrorChannel(address).makeServerStreamRequest(
                "ConsensusService",
                "subscribeTopic",
                new Uint8Array([0]),
                () => {},
                () => {},
                () => {},
            );
        }

        expect(
            FakeXMLHttpRequest.instances.map((xhr) => xhr.url),
        ).to.deep.equal([
            "https://mirror.example.com/com.hedera.mirror.api.proto.ConsensusService/subscribeTopic",
            "http://localhost:8080/com.hedera.mirror.api.proto.ConsensusService/subscribeTopic",
        ]);
    });
});
