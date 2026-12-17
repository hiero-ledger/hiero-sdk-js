import { KeyList, PrivateKey } from "../../src/index.js";

describe("KeyList", function () {
    const key1 = PrivateKey.generateED25519().publicKey;
    const key2 = PrivateKey.generateED25519().publicKey;
    const key3 = PrivateKey.generateECDSA().publicKey;

    it("is empty and has no threshold by default", function () {
        const list = new KeyList();

        expect(list.toArray()).to.deep.equal([]);
        expect(list.threshold).to.be.null;
    });

    it("wraps a single key in a list", function () {
        const list = new KeyList(key1);

        expect(list.toArray()).to.deep.equal([key1]);
    });

    it("keeps the keys and the threshold it is created with", function () {
        const list = new KeyList([key1, key2], 1);

        expect(list.toArray()).to.deep.equal([key1, key2]);
        expect(list.threshold).to.equal(1);
    });

    it("of() creates a list without a threshold", function () {
        const list = KeyList.of(key1, key2);

        expect(list.toArray()).to.deep.equal([key1, key2]);
        expect(list.threshold).to.be.null;
    });

    it("from() creates a list from an array, with or without a map function", function () {
        expect(KeyList.from([key1, key2]).toArray()).to.deep.equal([
            key1,
            key2,
        ]);
        expect(
            KeyList.from([key1, key2], (key) =>
                key === key1 ? key3 : key,
            ).toArray(),
        ).to.deep.equal([key3, key2]);
    });

    it("setThreshold() stores the threshold and returns the list", function () {
        const list = KeyList.of(key1, key2);

        expect(list.setThreshold(2)).to.equal(list);
        expect(list.threshold).to.equal(2);
    });

    it("push() adds keys and returns the new length", function () {
        const list = KeyList.of(key1);

        expect(list.push(key2, key3)).to.equal(3);
        expect(list.toArray()).to.deep.equal([key1, key2, key3]);
    });

    it("slice() returns a new list with the same threshold", function () {
        const list = new KeyList([key1, key2, key3], 2);

        const sliced = list.slice(1, 3);

        expect(sliced).to.be.instanceOf(KeyList);
        expect(sliced.toArray()).to.deep.equal([key2, key3]);
        expect(sliced.threshold).to.equal(2);
        expect(list.toArray()).to.deep.equal([key1, key2, key3]);
    });

    it("splice() removes keys and returns them in a new list", function () {
        const list = new KeyList([key1, key2, key3], 2);

        const removed = list.splice(0, 2, key3);

        expect(removed).to.be.instanceOf(KeyList);
        expect(removed.toArray()).to.deep.equal([key1, key2]);
        expect(removed.threshold).to.equal(2);
        expect(list.toArray()).to.deep.equal([key3, key3]);
    });

    it("can be iterated", function () {
        expect([...KeyList.of(key1, key2)]).to.deep.equal([key1, key2]);
    });

    it("toArray() returns a copy", function () {
        const list = KeyList.of(key1, key2);

        list.toArray().pop();

        expect(list.toArray()).to.deep.equal([key1, key2]);
    });

    it("toString() shows the threshold and the keys", function () {
        const list = new KeyList([key1, key2], 2);

        expect(list.toString()).to.equal(
            JSON.stringify({
                threshold: 2,
                keys: `${key1.toString()},${key2.toString()}`,
            }),
        );
    });
});
