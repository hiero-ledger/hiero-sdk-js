import Long from "long";
import { Timestamp } from "../../src/index.js";
import Cache from "../../src/Cache.js";
import { longFromOtherCopy } from "./utils/foreignLong.js";

describe("Timestamp", function () {
    it("keeps a Long from another copy of the long package exact", function () {
        const seconds = longFromOtherCopy("-9223372036854775807");
        const nanos = longFromOtherCopy("999999999");
        expect(seconds instanceof Long).to.be.false;
        expect(Long.isLong(seconds)).to.be.true;

        const timestamp = new Timestamp(seconds, nanos);

        expect(timestamp.seconds).to.be.instanceOf(Long);
        expect(timestamp.seconds.toString()).to.equal("-9223372036854775807");
        expect(timestamp.nanos.toString()).to.equal("999999999");
        expect(timestamp._toProtobuf().seconds.toString()).to.equal(
            "-9223372036854775807",
        );
    });

    it("plusNanos works correctly", async function () {
        let timestamp = new Timestamp(0, 999999998);

        expect(timestamp.seconds.toInt()).to.be.eql(0);
        expect(timestamp.nanos.toInt()).to.be.eql(999999998);

        timestamp = timestamp.plusNanos(1);

        expect(timestamp.seconds.toInt()).to.be.eql(0);
        expect(timestamp.nanos.toInt()).to.be.eql(999999999);

        timestamp = timestamp.plusNanos(1);

        expect(timestamp.seconds.toInt()).to.be.eql(1);
        expect(timestamp.nanos.toInt()).to.be.eql(0);

        timestamp = timestamp.plusNanos(1);

        expect(timestamp.seconds.toInt()).to.be.eql(1);
        expect(timestamp.nanos.toInt()).to.be.eql(1);
    });

    it("fromDate()", function () {
        let timestamp = Timestamp.fromDate(999999998);

        expect(timestamp.seconds.toInt()).to.be.eql(0);
        expect(timestamp.nanos.toInt()).to.be.eql(999999998);
    });

    it("fromDate() reads a Date", function () {
        const timestamp = Timestamp.fromDate(
            new Date("2024-01-02T03:04:05.678Z"),
        );

        expect(timestamp.seconds.toString()).to.equal("1704164645");
        expect(timestamp.nanos.toString()).to.equal("678000000");
    });

    it("fromDate() reads a date string", function () {
        const timestamp = Timestamp.fromDate("2024-01-02T03:04:05.678Z");

        expect(timestamp.seconds.toString()).to.equal("1704164645");
        expect(timestamp.nanos.toString()).to.equal("678000000");
    });

    it("fromDate() rejects a value that is not a number, string or Date", function () {
        expect(() => Timestamp.fromDate(true)).to.throw(
            TypeError,
            "invalid type 'boolean' for 'data', expected 'Date'",
        );
    });

    describe("compare()", function () {
        it("returns 0 for two equal timestamps", function () {
            expect(
                new Timestamp(5, 100).compare(new Timestamp(5, 100)),
            ).to.equal(0);
        });

        it("compares the seconds first", function () {
            expect(new Timestamp(4, 999).compare(new Timestamp(5, 0))).to.equal(
                -1,
            );
            expect(new Timestamp(5, 0).compare(new Timestamp(4, 999))).to.equal(
                1,
            );
        });

        it("compares the nanos when the seconds are equal", function () {
            expect(
                new Timestamp(5, 100).compare(new Timestamp(5, 200)),
            ).to.equal(-1);
            expect(
                new Timestamp(5, 200).compare(new Timestamp(5, 100)),
            ).to.equal(1);
        });

        it("sorts a list of timestamps from oldest to newest", function () {
            const timestamps = [
                new Timestamp(3, 0),
                new Timestamp(1, 5),
                new Timestamp(1, 2),
            ];

            timestamps.sort((a, b) => a.compare(b));

            expect(timestamps.map((timestamp) => timestamp.toString())).to.eql([
                "1.000000002",
                "1.000000005",
                "3.000000000",
            ]);
        });
    });

    describe("generate", function () {
        // every test starts a minute later than the last one, so the
        // timestamps of one test never collide with those of another
        let NOW = Math.floor(Date.now() / 1000) * 1000;

        beforeEach(function () {
            NOW += 60000;
            vi.useFakeTimers();
            vi.setSystemTime(NOW);
        });

        afterEach(function () {
            vi.useRealTimers();
            vi.restoreAllMocks();
            Cache.setTimeDrift(0);
        });

        it("does not add jitter when a collision is retried with hasJitter = false", function () {
            // the first two calls use random 0 for the nanos, the third
            // call (the retry) gets a different value
            vi.spyOn(Math, "random")
                .mockReturnValueOnce(0)
                .mockReturnValueOnce(0)
                .mockReturnValueOnce(0.5);

            const first = Timestamp.generate(false);
            const second = Timestamp.generate(false);

            expect(first.seconds.toNumber()).to.equal(NOW / 1000);
            expect(second.seconds.toNumber()).to.equal(NOW / 1000);
            expect(second.toString()).to.not.equal(first.toString());
        });

        it("forgets generated timestamps once the window has passed", function () {
            vi.spyOn(Math, "random").mockReturnValue(0.5);

            const first = Timestamp.generate(false);

            // move the clock forward and the drift back so the same
            // timestamp is generated again
            const elapsedSeconds = 25;
            vi.setSystemTime(NOW + elapsedSeconds * 1000);
            Cache.setTimeDrift(-elapsedSeconds);

            // would recurse forever if the old entry was still remembered
            const again = Timestamp.generate(false);

            expect(again.toString()).to.equal(first.toString());
        });

        it("still detects a collision inside the window", function () {
            const random = vi
                .spyOn(Math, "random")
                .mockReturnValueOnce(0.5)
                .mockReturnValueOnce(0.5)
                .mockReturnValueOnce(0.25);

            const first = Timestamp.generate(false);
            const second = Timestamp.generate(false);

            expect(second.toString()).to.not.equal(first.toString());
            expect(random).toHaveBeenCalledTimes(3);
        });
    });
});
