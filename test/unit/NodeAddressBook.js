import Long from "long";
import { AccountId, NodeAddressBook } from "../../src/index.js";
import NodeAddress from "../../src/address_book/NodeAddress.js";
import Endpoint from "../../src/address_book/Endpoint.js";

describe("NodeAddressBook", function () {
    const json = {
        nodeAddresses: [
            {
                publicKey: "308201a2300d06092a864886f70d01010105000382018f00",
                nodeId: "0",
                accountId: "0.0.3",
                certHash: "9a3f0c",
                addresses: [
                    { address: "node0.example.com", port: "50211" },
                    { address: "node0.example.com", port: "50212" },
                ],
                description: "node 0",
                stake: "1000",
            },
            {
                publicKey: "308201a2300d06092a864886f70d01010105000382018f01",
                nodeId: "1",
                accountId: "0.0.4",
                certHash: "5b7e21",
                addresses: [{ address: "node1.example.com", port: "50211" }],
                description: "node 1",
                stake: "2000",
            },
        ],
    };

    /**
     * @returns {NodeAddressBook}
     */
    function addressBook() {
        return new NodeAddressBook({
            nodeAddresses: json.nodeAddresses.map((nodeAddress) =>
                NodeAddress.fromJSON(nodeAddress),
            ),
        });
    }

    it("NodeAddress.fromJSON() reads every field", function () {
        const nodeAddress = NodeAddress.fromJSON(json.nodeAddresses[0]);

        expect(nodeAddress.publicKey).to.equal(json.nodeAddresses[0].publicKey);
        expect(nodeAddress.nodeId.toString()).to.equal("0");
        expect(nodeAddress.accountId.toString()).to.equal("0.0.3");
        expect(new TextDecoder().decode(nodeAddress.certHash)).to.equal(
            "9a3f0c",
        );
        expect(nodeAddress.addresses).to.have.length(2);
        expect(nodeAddress.addresses[0].toString()).to.equal(
            "node0.example.com:50211",
        );
        expect(nodeAddress.description).to.equal("node 0");
        expect(nodeAddress.stake.toString()).to.equal("1000");
    });

    it("NodeAddress.toJSON() returns what fromJSON() was given", function () {
        const nodeAddress = NodeAddress.fromJSON(json.nodeAddresses[0]);

        expect(nodeAddress.toJSON()).to.deep.equal(json.nodeAddresses[0]);
        expect(nodeAddress.toString()).to.equal(
            JSON.stringify(json.nodeAddresses[0]),
        );
    });

    it("NodeAddress setters store the values and return the node address", function () {
        const endpoint = new Endpoint({
            address: "node5.example.com",
            port: 50211,
        });
        const nodeAddress = new NodeAddress();

        expect(nodeAddress.setPublicKey("abcd")).to.equal(nodeAddress);
        expect(nodeAddress.setNodeId(Long.fromNumber(5))).to.equal(nodeAddress);
        expect(nodeAddress.setAccountId("0.0.8")).to.equal(nodeAddress);
        expect(nodeAddress.setCertHash(Uint8Array.of(1, 2, 3))).to.equal(
            nodeAddress,
        );
        expect(nodeAddress.setAddresses([endpoint])).to.equal(nodeAddress);
        expect(nodeAddress.setDescription("node 5")).to.equal(nodeAddress);
        expect(nodeAddress.setStake(Long.fromNumber(7))).to.equal(nodeAddress);

        expect(nodeAddress.publicKey).to.equal("abcd");
        expect(nodeAddress.nodeId.toNumber()).to.equal(5);
        expect(nodeAddress.accountId).to.be.instanceOf(AccountId);
        expect(nodeAddress.accountId.toString()).to.equal("0.0.8");
        expect(nodeAddress.certHash).to.deep.equal(Uint8Array.of(1, 2, 3));
        expect(nodeAddress.addresses).to.deep.equal([endpoint]);
        expect(nodeAddress.description).to.equal("node 5");
        expect(nodeAddress.stake.toNumber()).to.equal(7);
    });

    it("a new NodeAddress is empty", function () {
        expect(new NodeAddress().toJSON()).to.deep.equal({
            publicKey: null,
            nodeId: null,
            accountId: null,
            certHash: null,
            addresses: [],
            description: null,
            stake: null,
        });
    });

    it("toJSON() and toString() list every node address", function () {
        expect(addressBook().toJSON()).to.deep.equal(json);
        expect(addressBook().toString()).to.equal(JSON.stringify(json));
    });

    it("toBytes() and fromBytes() keep every field", function () {
        const decoded = NodeAddressBook.fromBytes(addressBook().toBytes());

        expect(decoded.nodeAddresses).to.have.length(2);
        expect(decoded.toJSON()).to.deep.equal(json);
    });

    it("a new NodeAddressBook is empty", function () {
        const book = new NodeAddressBook();

        expect(book.nodeAddresses).to.deep.equal([]);
        expect(book.toJSON()).to.deep.equal({ nodeAddresses: [] });
        expect(
            NodeAddressBook.fromBytes(book.toBytes()).nodeAddresses,
        ).to.deep.equal([]);
    });

    it("setNodeAddresses() replaces the list", function () {
        const book = addressBook();
        const nodeAddress = NodeAddress.fromJSON(json.nodeAddresses[1]);

        expect(book.setNodeAddresses([nodeAddress])).to.equal(book);
        expect(book.nodeAddresses).to.deep.equal([nodeAddress]);
    });
});
