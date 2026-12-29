import {
    AccountCreateTransaction,
    AccountId,
    BatchTransaction,
    FileAppendTransaction,
    RegisteredNodeCreateTransaction,
    ScheduleCreateTransaction,
    Timestamp,
    Transaction,
    TransactionId,
    TransferTransaction,
} from "../../src/index.js";
import * as HieroProto from "@hiero-ledger/proto";

// Field 1000, varint 300, including the tag.
const UNKNOWN = new Uint8Array([0xc0, 0x3e, 0xac, 0x02]);

/**
 * @param {HieroProto.proto.ITransactionBody} data
 * @returns {Uint8Array}
 */
function bodyBytes(data) {
    return HieroProto.proto.TransactionBody.encode({
        transactionID: {
            accountID: { accountNum: 1001 },
            transactionValidStart: { seconds: 1700000000 },
        },
        nodeAccountID: { accountNum: 3 },
        ...data,
    }).finish();
}

/**
 * Encode an already assembled nested message without decoding away its unknowns.
 * @param {number} fieldNumber
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
function messageField(fieldNumber, bytes) {
    return HieroProto.Writer.create()
        .uint32((fieldNumber << 3) | 2)
        .bytes(bytes)
        .finish();
}

/**
 * @param {Uint8Array} bytes
 * @returns {HieroProto.proto.ITransaction}
 */
function signedTransaction(bytes) {
    return {
        signedTransactionBytes: HieroProto.proto.SignedTransaction.encode({
            bodyBytes: bytes,
        }).finish(),
    };
}

/**
 * @param {...Uint8Array} bodies
 * @returns {Uint8Array}
 */
function transactionList(...bodies) {
    return HieroProto.proto.TransactionList.encode({
        transactionList: bodies.map(signedTransaction),
    }).finish();
}

/**
 * @param {string} path
 * @param {number} offset
 * @returns {{path: string, offset: number, fieldNumber: number, wireType: number, data: Uint8Array}}
 */
function unknownAt(path, offset) {
    return { path, offset, fieldNumber: 1000, wireType: 0, data: UNKNOWN };
}

/**
 * @returns {Uint8Array}
 */
function nestedTransferBytes() {
    const amounts = [1001, 1002].map((accountNum, index) => {
        const account = new Uint8Array([
            ...HieroProto.proto.AccountID.encode({ accountNum }).finish(),
            ...UNKNOWN,
        ]);
        return new Uint8Array([
            ...messageField(1, account),
            ...HieroProto.proto.AccountAmount.encode({
                amount: index === 0 ? -1 : 1,
            }).finish(),
            ...(index === 0 ? UNKNOWN : []),
        ]);
    });
    const transfers = new Uint8Array([
        ...messageField(1, amounts[0]),
        ...messageField(1, amounts[1]),
        ...UNKNOWN,
    ]);
    return new Uint8Array([...messageField(1, transfers), ...UNKNOWN]);
}

// Offsets in the hand-assembled CryptoTransfer payload above: both account IDs,
// the first AccountAmount, the TransferList and the CryptoTransfer itself.
const nestedOffsets = [9, 15, 26, 32, 36];

/**
 * @param {...Uint8Array} children
 * @returns {Uint8Array}
 */
function batchBodyBytes(...children) {
    return bodyBytes({
        atomicBatch: {
            transactions: children.map((bytes) =>
                HieroProto.proto.SignedTransaction.encode({
                    bodyBytes: bytes,
                }).finish(),
            ),
        },
    });
}

/**
 * @returns {{bytes: Uint8Array, nestedStart: number, childLength: number}}
 */
function batchWithUnknownChild() {
    const prefix = bodyBytes({
        nodeAccountID: null,
        batchKey: { ed25519: new Uint8Array(32).fill(1) },
    });
    const child = new Uint8Array([
        ...prefix,
        ...messageField(14, nestedTransferBytes()),
        ...UNKNOWN,
    ]);
    return {
        bytes: transactionList(
            batchBodyBytes(bodyBytes({ cryptoTransfer: {} }), child),
        ),
        nestedStart: prefix.length + 2,
        childLength: child.length,
    };
}

describe("Transaction.getUnknownFields", function () {
    it("returns an empty array for a new transaction", function () {
        expect(new TransferTransaction().getUnknownFields()).to.deep.equal([]);
    });

    it("returns an empty array for a decoded body with no unknown fields", function () {
        const transaction = Transaction.fromBytes(
            transactionList(bodyBytes({ cryptoTransfer: {} })),
        );

        expect(transaction.getUnknownFields()).to.deep.equal([]);
    });

    const envelopes = [
        {
            name: "a legacy raw Transaction",
            encode: (bytes) =>
                HieroProto.proto.Transaction.encode({
                    bodyBytes: bytes,
                }).finish(),
        },
        {
            name: "a legacy TransactionList",
            encode: (bytes) =>
                HieroProto.proto.TransactionList.encode({
                    transactionList: [{ bodyBytes: bytes }],
                }).finish(),
        },
        {
            name: "a modern raw Transaction with signed bytes",
            encode: (bytes) =>
                HieroProto.proto.Transaction.encode(
                    signedTransaction(bytes),
                ).finish(),
        },
        {
            name: "a modern TransactionList with signed bytes",
            encode: transactionList,
        },
    ];

    for (const { name, encode } of envelopes) {
        it(`reports a top-level body field from ${name}`, function () {
            const bytes = new Uint8Array([
                ...bodyBytes({ cryptoTransfer: {} }),
                ...UNKNOWN,
            ]);
            const transaction = Transaction.fromBytes(encode(bytes));

            expect(transaction).to.be.instanceOf(TransferTransaction);
            expect(transaction.getUnknownFields()).to.deep.equal([
                unknownAt("bodies[0]", bytes.length - UNKNOWN.length),
            ]);
        });
    }

    it("isolates audit snapshots across independent raw legacy imports", function () {
        const imported = [];
        for (let index = 0; index < 12; index++) {
            const known = bodyBytes({ cryptoTransfer: {} });
            const unknown = HieroProto.Writer.create()
                .uint32((10000 + index) * 8)
                .uint32(300 + index)
                .finish();
            const input = HieroProto.proto.Transaction.encode({
                bodyBytes: new Uint8Array([...known, ...unknown]),
            }).finish();
            const transaction = Transaction.fromBytes(input);
            const expected = [
                {
                    path: "bodies[0]",
                    offset: known.length,
                    fieldNumber: 10000 + index,
                    wireType: 0,
                    data: new Uint8Array(unknown),
                },
            ];

            expect(transaction.getUnknownFields()).to.deep.equal(expected);
            imported.push({ transaction, expected });
        }

        for (const { transaction, expected } of imported) {
            expect(transaction.getUnknownFields()).to.deep.equal(expected);
        }
    });

    it("keeps body ordering when one envelope contains both legacy and signed bodies", function () {
        const transaction = Transaction.fromBytes(
            HieroProto.proto.TransactionList.encode({
                transactionList: [
                    {
                        bodyBytes: bodyBytes({
                            transactionID: null,
                            nodeAccountID: null,
                            cryptoTransfer: {},
                        }),
                        ...signedTransaction(
                            new Uint8Array([
                                ...bodyBytes({
                                    transactionID: null,
                                    nodeAccountID: null,
                                    cryptoTransfer: {},
                                }),
                                ...UNKNOWN,
                            ]),
                        ),
                    },
                ],
            }).finish(),
        );

        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[1]", 2),
        ]);
    });

    const wireFields = [
        {
            wireType: 0,
            bytes: HieroProto.Writer.create()
                .uint32(1000 << 3)
                .uint32(300)
                .finish(),
            expected: new Uint8Array([0xc0, 0x3e, 0xac, 0x02]),
        },
        {
            wireType: 1,
            bytes: HieroProto.Writer.create()
                .uint32((1000 << 3) | 1)
                .fixed64("72623859790382856")
                .finish(),
            expected: new Uint8Array([0xc1, 0x3e, 8, 7, 6, 5, 4, 3, 2, 1]),
        },
        {
            wireType: 2,
            bytes: HieroProto.Writer.create()
                .uint32((1000 << 3) | 2)
                .bytes(new Uint8Array([1, 2, 3]))
                .finish(),
            expected: new Uint8Array([0xc2, 0x3e, 3, 1, 2, 3]),
        },
        {
            wireType: 3,
            bytes: HieroProto.Writer.create()
                .uint32((1000 << 3) | 3)
                .uint32(1 << 3)
                .uint32(7)
                .uint32((1000 << 3) | 4)
                .finish(),
            expected: new Uint8Array([0xc3, 0x3e, 8, 7, 0xc4, 0x3e]),
        },
        {
            wireType: 5,
            bytes: HieroProto.Writer.create()
                .uint32((1000 << 3) | 5)
                .fixed32(0x12345678)
                .finish(),
            expected: new Uint8Array([0xc5, 0x3e, 0x78, 0x56, 0x34, 0x12]),
        },
    ];

    for (const { wireType, bytes, expected } of wireFields) {
        it(`returns the complete tag and value for wire type ${wireType}`, function () {
            const transaction = Transaction.fromBytes(
                transactionList(
                    new Uint8Array([
                        ...bodyBytes({ cryptoTransfer: {} }),
                        ...bytes,
                    ]),
                ),
            );

            expect(transaction.getUnknownFields()).to.deep.equal([
                {
                    path: "bodies[0]",
                    offset: bodyBytes({ cryptoTransfer: {} }).length,
                    fieldNumber: 1000,
                    wireType,
                    data: expected,
                },
            ]);
        });
    }

    it("retains noncanonical original tag and value bytes without re-encoding them", function () {
        const raw = new Uint8Array([0xc0, 0xbe, 0, 0xac, 0x82, 0]);
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([...bodyBytes({ cryptoTransfer: {} }), ...raw]),
            ),
        );

        expect(transaction.getUnknownFields()).to.deep.equal([
            {
                path: "bodies[0]",
                offset: 21,
                fieldNumber: 1000,
                wireType: 0,
                data: raw,
            },
        ]);
    });

    it("reports original body offsets throughout a nested transfer with repeated account IDs", function () {
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([
                    ...bodyBytes({}),
                    ...messageField(14, nestedTransferBytes()),
                ]),
            ),
        );

        expect(transaction.getUnknownFields()).to.have.deep.members(
            nestedOffsets.map((offset) => unknownAt("bodies[0]", 21 + offset)),
        );
    });

    for (const [name, markerField] of [
        ["MirrorNodeEndpoint", 6],
        ["RpcRelayEndpoint", 7],
    ]) {
        it(`reports the actual field number inside the ${name} endpoint marker`, function () {
            const bytes = messageField(
                78,
                messageField(3, messageField(markerField, UNKNOWN)),
            );
            const transaction = Transaction.fromBytes(transactionList(bytes));

            expect(transaction).to.be.instanceOf(
                RegisteredNodeCreateTransaction,
            );
            expect(transaction.getUnknownFields()).to.deep.equal([
                unknownAt("bodies[0]", 7),
            ]);
        });
    }

    it("reports unknowns in a nested oneof child discarded by a later member", function () {
        const publicKey = new Uint8Array(32).fill(1);
        const key = new Uint8Array([
            ...messageField(6, UNKNOWN),
            ...HieroProto.proto.Key.encode({ ed25519: publicKey }).finish(),
        ]);
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([
                    ...bodyBytes({}),
                    ...messageField(11, messageField(1, key)),
                ]),
            ),
        );

        expect(transaction).to.be.instanceOf(AccountCreateTransaction);
        expect(transaction.key.toBytesRaw()).to.deep.equal(publicKey);
        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0]", 25),
        ]);
    });

    it("retains repeated occurrences of the same unknown field without deduplication", function () {
        const other = HieroProto.Writer.create()
            .uint32(1001 << 3)
            .uint32(7)
            .finish();
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([
                    ...bodyBytes({ cryptoTransfer: {} }),
                    ...UNKNOWN,
                    ...other,
                    ...UNKNOWN,
                ]),
            ),
        );

        expect(transaction.getUnknownFields()).to.have.deep.members([
            unknownAt("bodies[0]", 21),
            {
                path: "bodies[0]",
                offset: 25,
                fieldNumber: 1001,
                wireType: 0,
                data: new Uint8Array([0xc8, 0x3e, 7]),
            },
            unknownAt("bodies[0]", 28),
        ]);
    });

    it("reports unknowns in schedule creation, its scheduled body and its payload", function () {
        const scheduledBody = new Uint8Array([
            ...HieroProto.proto.SchedulableTransactionBody.encode({
                memo: "scheduled audit",
            }).finish(),
            ...messageField(9, UNKNOWN),
            ...UNKNOWN,
        ]);
        const scheduleCreate = new Uint8Array([
            ...messageField(1, scheduledBody),
            ...UNKNOWN,
        ]);
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([
                    ...bodyBytes({}),
                    ...messageField(42, scheduleCreate),
                ]),
            ),
        );

        expect(transaction).to.be.instanceOf(ScheduleCreateTransaction);
        expect(transaction.getUnknownFields()).to.have.deep.members([
            unknownAt("bodies[0]", 43),
            unknownAt("bodies[0]", 47),
            unknownAt("bodies[0]", 51),
        ]);
    });

    it("accepts a scheduled unknown whose tag collides with a TransactionBody field", function () {
        // Field 1 expects a varint here; these bytes would be a malformed
        // TransactionID if preserved while converting the scheduled body.
        const collision = messageField(1, new Uint8Array([0x80]));
        const scheduledBody = new Uint8Array([
            ...HieroProto.proto.SchedulableTransactionBody.encode({
                cryptoTransfer: {},
            }).finish(),
            ...collision,
        ]);
        const transaction = Transaction.fromBytes(
            transactionList(
                new Uint8Array([
                    ...bodyBytes({}),
                    ...messageField(42, messageField(1, scheduledBody)),
                ]),
            ),
        );

        expect(transaction).to.be.instanceOf(ScheduleCreateTransaction);
        expect(transaction.getUnknownFields()).to.deep.equal([
            {
                path: "bodies[0]",
                offset: 26,
                fieldNumber: 1,
                wireType: 2,
                data: new Uint8Array([0x0a, 1, 0x80]),
            },
        ]);
    });

    it("reports unknowns in signed batch child bodies with the child index", function () {
        const { bytes, nestedStart, childLength } = batchWithUnknownChild();
        const transaction = Transaction.fromBytes(bytes);
        const childPath = "bodies[0].atomicBatch.transactions[1].bodyBytes";

        expect(transaction).to.be.instanceOf(BatchTransaction);
        expect(transaction.innerTransactions).to.have.lengthOf(2);
        expect(transaction.getUnknownFields()).to.have.deep.members([
            unknownAt(childPath, childLength - UNKNOWN.length),
            ...nestedOffsets.map((offset) =>
                unknownAt(childPath, nestedStart + offset),
            ),
        ]);
    });

    it("exposes batch child unknowns through the inner SDK transaction getter", function () {
        const { bytes, nestedStart, childLength } = batchWithUnknownChild();
        const transaction = Transaction.fromBytes(bytes);
        const child = transaction.innerTransactions[1];

        expect(child).to.be.instanceOf(TransferTransaction);
        expect(child.getUnknownFields()).to.have.deep.members([
            unknownAt("bodies[0]", childLength - UNKNOWN.length),
            ...nestedOffsets.map((offset) =>
                unknownAt("bodies[0]", nestedStart + offset),
            ),
        ]);
    });

    it("recursively reports opaque batch child body buffers", function () {
        const child = new Uint8Array([
            ...bodyBytes({ cryptoTransfer: {} }),
            ...UNKNOWN,
        ]);
        const transaction = Transaction.fromBytes(
            transactionList(batchBodyBytes(batchBodyBytes(child))),
        );

        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt(
                "bodies[0].atomicBatch.transactions[0].bodyBytes.atomicBatch.transactions[0].bodyBytes",
                21,
            ),
        ]);
    });

    it("does not interpret protobuf-looking contents of a known bytes field as unknowns", function () {
        const transaction = Transaction.fromBytes(
            transactionList(
                bodyBytes({
                    fileAppend: {
                        fileID: { fileNum: 12 },
                        contents: UNKNOWN,
                    },
                }),
            ),
        );

        expect(transaction).to.be.instanceOf(FileAppendTransaction);
        expect(transaction.contents).to.deep.equal(UNKNOWN);
        expect(transaction.getUnknownFields()).to.deep.equal([]);
    });

    it("reports an unknown found only in a later node body", function () {
        const transaction = Transaction.fromBytes(
            transactionList(
                bodyBytes({ cryptoTransfer: {} }),
                new Uint8Array([
                    ...bodyBytes({
                        nodeAccountID: { accountNum: 4 },
                        cryptoTransfer: {},
                    }),
                    ...UNKNOWN,
                ]),
            ),
        );

        expect(
            transaction.nodeAccountIds.map((id) => id.toString()),
        ).to.deep.equal(["0.0.3", "0.0.4"]);
        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[1]", 21),
        ]);
    });

    it("reports an unknown found only in a later chunk body", function () {
        const original = new FileAppendTransaction()
            .setFileId("0.0.12")
            .setChunkSize(5)
            .setContents("helloworld")
            .setNodeAccountIds([new AccountId(3)])
            .setTransactionId(
                TransactionId.withValidStart(
                    new AccountId(1001),
                    new Timestamp(1700000000, 0),
                ),
            )
            .freeze();
        const list = HieroProto.proto.TransactionList.decode(
            original.toBytes(),
        );
        expect(list.transactionList).to.have.lengthOf(2);
        const later = HieroProto.proto.SignedTransaction.decode(
            list.transactionList[1].signedTransactionBytes,
        );
        list.transactionList[1] = signedTransaction(
            new Uint8Array([...later.bodyBytes, ...UNKNOWN]),
        );
        const transaction = Transaction.fromBytes(
            HieroProto.proto.TransactionList.encode(list).finish(),
        );

        expect(transaction).to.be.instanceOf(FileAppendTransaction);
        expect(transaction.contents).to.deep.equal(original.contents);
        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[1]", later.bodyBytes.length),
        ]);
    });

    it("retains original unknowns when public signable bytes change before the first audit", function () {
        const input = new Uint8Array([
            0x0a, 0x1d, 0x2a, 0x1b, 0x0a, 0x19, 0x0a, 0x0d, 0x0a, 0x06, 0x08,
            0x80, 0xe2, 0xcf, 0xaa, 0x06, 0x12, 0x03, 0x18, 0xe9, 0x07, 0x12,
            0x02, 0x18, 0x03, 0x72, 0x00, 0xc0, 0x3e, 0xac, 0x02,
        ]);
        const transaction = Transaction.fromBytes(input);
        transaction.signableNodeBodyBytesList[0].signableTransactionBodyBytes.set(
            [0x98, 0x00, 0xac, 0x02],
            21,
        );

        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0]", 21),
        ]);
    });

    it("protects parent and child audits from public batch child signable byte mutations", function () {
        const childBody = new Uint8Array([
            ...bodyBytes({ cryptoTransfer: {} }),
            ...UNKNOWN,
        ]);
        const transaction = Transaction.fromBytes(
            transactionList(batchBodyBytes(childBody)),
        );
        const child = transaction.innerTransactions[0];
        child.signableNodeBodyBytesList[0].signableTransactionBodyBytes.set(
            [0x98, 0x00, 0xac, 0x02],
            21,
        );

        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0].atomicBatch.transactions[0].bodyBytes", 21),
        ]);
        expect(child.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0]", 21),
        ]);
    });

    it("returns defensive copies of the array, entries and bytes on every read", function () {
        const input = transactionList(
            new Uint8Array([...bodyBytes({ cryptoTransfer: {} }), ...UNKNOWN]),
        );
        const transaction = Transaction.fromBytes(input);
        input.fill(0);
        const first = transaction.getUnknownFields();
        const second = transaction.getUnknownFields();

        expect(first).not.to.equal(second);
        expect(first[0]).not.to.equal(second[0]);
        expect(first[0].data).not.to.equal(second[0].data);
        first[0].path = "changed";
        first[0].offset = 0;
        first[0].fieldNumber = 1;
        first[0].wireType = 2;
        first[0].data.fill(0);
        first.length = 0;

        expect(second).to.deep.equal([unknownAt("bodies[0]", 21)]);
        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0]", 21),
        ]);
    });

    // Buffer inputs are specific to Node; the Uint8Array case above runs everywhere.
    it.runIf(typeof Buffer !== "undefined")(
        "protects Node Buffer input before the first getter read",
        function () {
            const input = Buffer.from(
                transactionList(
                    new Uint8Array([
                        ...bodyBytes({ cryptoTransfer: {} }),
                        ...UNKNOWN,
                    ]),
                ),
            );
            const transaction = Transaction.fromBytes(input);
            input.fill(0);

            expect(transaction.getUnknownFields()).to.deep.equal([
                unknownAt("bodies[0]", 21),
            ]);
        },
    );

    it("retains the decoded audit snapshot after SDK mutations and serialization", function () {
        // Legacy list bodies remain mutable, so rebuilding can replace the wire body.
        const transaction = Transaction.fromBytes(
            HieroProto.proto.TransactionList.encode({
                transactionList: [
                    {
                        bodyBytes: new Uint8Array([
                            ...bodyBytes({ cryptoTransfer: {} }),
                            ...UNKNOWN,
                        ]),
                    },
                ],
            }).finish(),
        );

        transaction.setTransactionMemo("updated after decoding");
        transaction.toBytes();

        expect(transaction.transactionMemo).to.equal("updated after decoding");
        expect(transaction.getUnknownFields()).to.deep.equal([
            unknownAt("bodies[0]", 21),
        ]);
    });

    it("preserves original body bytes, including nested unknowns, through toBytes", function () {
        const body = new Uint8Array([
            ...bodyBytes({}),
            ...messageField(14, nestedTransferBytes()),
            ...UNKNOWN,
        ]);
        const transaction = Transaction.fromBytes(transactionList(body));
        const roundTrip = HieroProto.proto.TransactionList.decode(
            transaction.toBytes(),
        );
        const signed = HieroProto.proto.SignedTransaction.decode(
            roundTrip.transactionList[0].signedTransactionBytes,
        );

        expect(signed.bodyBytes).to.deep.equal(body);
    });

    it("leaves protobuf readers discarding unknowns by default after SDK decoding", function () {
        const known = bodyBytes({ cryptoTransfer: {} });
        const body = new Uint8Array([...known, ...UNKNOWN]);
        const tag = HieroProto.Reader.prototype.tag;
        const skipType = HieroProto.Reader.prototype.skipType;
        Transaction.fromBytes(transactionList(body));

        expect(HieroProto.Reader.prototype.tag).to.equal(tag);
        expect(HieroProto.Reader.prototype.skipType).to.equal(skipType);
        const reader = HieroProto.Reader.create(body);
        expect(reader.discardUnknown).to.equal(true);
        const decoded = HieroProto.proto.TransactionBody.decode(reader);
        expect(decoded.$unknowns).to.be.undefined;
        expect(
            HieroProto.proto.TransactionBody.encode(decoded).finish(),
        ).to.deep.equal(known);
    });

    for (const { name, suffix } of [
        {
            name: "a truncated length-delimited unknown",
            suffix: new Uint8Array([0xc2, 0x3e, 3, 1]),
        },
        {
            name: "an invalid unknown wire type",
            suffix: new Uint8Array([0xc6, 0x3e]),
        },
    ]) {
        it(`rejects a malformed body containing ${name}`, function () {
            const malformed = new Uint8Array([
                ...bodyBytes({ cryptoTransfer: {} }),
                ...suffix,
            ]);

            expect(() =>
                Transaction.fromBytes(transactionList(malformed)),
            ).to.throw();
            expect(() =>
                Transaction.fromBytes(
                    transactionList(batchBodyBytes(malformed)),
                ),
            ).to.throw();
        });
    }

    for (const data of [{ cryptoDelete: {} }, { systemDelete: {} }]) {
        it(`still rejects multiple body data fields including ${
            Object.keys(data)[0]
        }`, function () {
            const ambiguous = new Uint8Array([
                ...bodyBytes({ cryptoTransfer: {} }),
                ...HieroProto.proto.TransactionBody.encode(data).finish(),
                ...UNKNOWN,
            ]);

            expect(() =>
                Transaction.fromBytes(transactionList(ambiguous)),
            ).to.throw(/more than one data field/);
        });
    }

    it("rejects ambiguous batch child data fields instead of treating them as unknowns", function () {
        const ambiguous = new Uint8Array([
            ...bodyBytes({ cryptoTransfer: {} }),
            ...HieroProto.proto.TransactionBody.encode({
                cryptoDelete: {},
            }).finish(),
            ...UNKNOWN,
        ]);

        expect(() =>
            Transaction.fromBytes(transactionList(batchBodyBytes(ambiguous))),
        ).to.throw(/more than one data field/);
    });
});
