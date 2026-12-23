import {
    TransferTransaction,
    HbarUnit,
    Hbar,
    TokenId,
    AccountId,
    Transaction,
    TransactionId,
    Timestamp,
    NftId,
    Client,
} from "../../src/index.js";
import BadEntityIdError from "../../src/BadEntityIdError.js";
import FungibleHookCall from "../../src/hooks/FungibleHookCall.js";
import FungibleHookType from "../../src/hooks/FungibleHookType.js";
import NftHookCall from "../../src/hooks/NftHookCall.js";
import NftHookType from "../../src/hooks/NftHookType.js";
import EvmHookCall from "../../src/hooks/EvmHookCall.js";
import Long from "long";

describe("TransferTransaction", function () {
    const tokenId1 = new TokenId(1, 1, 1);
    const tokenId2 = new TokenId(2, 2, 2);
    const tokenId3 = new TokenId(3, 3, 3);
    const tokenId4 = new TokenId(4, 4, 4);
    const accountId1 = new AccountId(1, 1, 1);
    const accountId2 = new AccountId(2, 2, 2);
    const accountId3 = new AccountId(3, 3, 3);
    const accountId4 = new AccountId(4, 4, 4);
    const timestamp1 = new Timestamp(4, 4);

    it("should combine multiple same accountId transfers into one transfer", function () {
        const expectedHbar = 3;
        const accountId = "0.0.0";

        const transfer = new TransferTransaction()
            .addHbarTransfer(accountId, 1)
            .addHbarTransfer(accountId, 1);

        transfer.addHbarTransfer(accountId, 1);
        transfer.addHbarTransfer("0.0.1", 1);

        expect(
            transfer.hbarTransfers.get(accountId).to(HbarUnit.Hbar).toNumber(),
        ).to.be.equal(new Hbar(expectedHbar).to(HbarUnit.Hbar).toNumber());
    });

    it("should use nftid case for addNftTransfer", function () {
        let transferTransaction = new TransferTransaction();

        let tokenId = new TokenId(1, 2, 3);
        let serial = Long.fromString("1234567890");

        let nftId = new NftId(tokenId, serial);
        let sender = AccountId.fromString("1.1.1");
        let recipient = AccountId.fromString("2.2.2");

        let check = {
            serial: serial,
            sender: sender,
            recipient: recipient,
            isApproved: false,
        };

        transferTransaction.addNftTransfer(nftId, sender, recipient);

        expect(
            transferTransaction.nftTransfers.values().next().value[0],
        ).to.eql(check);
        expect(transferTransaction.nftTransfers.keys().next().value).to.eql(
            tokenId,
        );
    });

    it("should use tokenId/serial case for addNftTransfer", function () {
        let transferTransaction = new TransferTransaction();

        let tokenId = new TokenId(1, 2, 3);
        let serial = Long.fromString("1234567890");

        let sender = AccountId.fromString("1.1.1");
        let recipient = AccountId.fromString("2.2.2");

        let check = {
            serial: serial,
            sender: sender,
            recipient: recipient,
            isApproved: false,
        };

        transferTransaction.addNftTransfer(tokenId, serial, sender, recipient);

        expect(
            transferTransaction.nftTransfers.values().next().value[0],
        ).to.eql(check);
        expect(transferTransaction.nftTransfers.keys().next().value).to.eql(
            tokenId,
        );
    });

    it("should parse string NftId", function () {
        let transferTransaction = new TransferTransaction();

        let tokenId = "1.2.3/555";
        let serial = Long.fromString("555");

        let sender = AccountId.fromString("1.1.1");
        let recipient = AccountId.fromString("2.2.2");

        let check = {
            serial: serial,
            sender: sender,
            recipient: recipient,
            isApproved: false,
        };

        transferTransaction.addNftTransfer(tokenId, sender, recipient);

        expect(
            transferTransaction.nftTransfers.values().next().value[0],
        ).to.eql(check);
        expect(transferTransaction.nftTransfers.keys().next().value).to.eql(
            TokenId.fromString("1.2.3"),
        );
    });

    it("should parse string TokenId", function () {
        let transferTransaction = new TransferTransaction();

        let tokenId = "1.2.3";
        let serial = Long.fromString("555");

        let sender = AccountId.fromString("1.1.1");
        let recipient = AccountId.fromString("2.2.2");

        let check = {
            serial: serial,
            sender: sender,
            recipient: recipient,
            isApproved: false,
        };

        transferTransaction.addNftTransfer(tokenId, serial, sender, recipient);

        expect(
            transferTransaction.nftTransfers.values().next().value[0],
        ).to.eql(check);
        expect(transferTransaction.nftTransfers.keys().next().value).to.eql(
            TokenId.fromString("1.2.3"),
        );
    });

    it("should save decimals", function () {
        const transferTransaction = new TransferTransaction()
            .addTokenTransferWithDecimals(tokenId2, accountId4, -1, 10)
            .addTokenTransferWithDecimals(tokenId2, accountId3, 2, 10)
            .addTokenTransferWithDecimals(tokenId1, accountId2, -3, 11)
            .addTokenTransferWithDecimals(tokenId1, accountId1, -4, 11);

        const expectedDecimals = transferTransaction.tokenIdDecimals;

        expect(expectedDecimals.size).to.equal(2);
        expect(expectedDecimals.get(tokenId1)).to.equal(11);
        expect(expectedDecimals.get(tokenId2)).to.equal(10);
    });

    it("should order transfers", function () {
        const serialNum1 = Long.fromNumber(111);
        const serialNum2 = Long.fromNumber(222);

        const transaction = new TransferTransaction()
            // Insert in reverse order to confirm they get reordered
            .addNftTransfer(
                new NftId(tokenId4, serialNum1),
                accountId2,
                accountId4,
            )
            .addNftTransfer(tokenId4, serialNum1, accountId1, accountId3)
            .addNftTransfer(tokenId4, serialNum2, accountId3, accountId1)
            .addNftTransfer(
                new NftId(tokenId3, serialNum1),
                accountId1,
                accountId2,
            )
            .addNftTransfer(
                new NftId(tokenId3, serialNum2),
                accountId2,
                accountId1,
            )
            .addTokenTransferWithDecimals(tokenId2, accountId4, -1, 10)
            .addTokenTransferWithDecimals(tokenId2, accountId3, 2, 10)
            .addTokenTransferWithDecimals(tokenId1, accountId2, -3, 11)
            .addTokenTransferWithDecimals(tokenId1, accountId1, -4, 11)
            .addHbarTransfer(accountId2, -1)
            .addHbarTransfer(accountId1, 1)
            .setHbarTransferApproval(accountId1, true)
            .setTokenTransferApproval(tokenId1, accountId1, true)
            .setNftTransferApproval(new NftId(tokenId4, serialNum1), true)
            .setTransactionId(new TransactionId(accountId3, timestamp1))
            .setNodeAccountIds([accountId4])
            .freeze();

        const transferTransaction = Transaction.fromBytes(
            transaction.toBytes(),
        );

        const data = transferTransaction._makeTransactionData();

        expect(data.transfers.accountAmounts).toEqual([
            {
                accountID: {
                    shardNum: Long.fromNumber(1),
                    realmNum: Long.fromNumber(1),
                    accountNum: Long.fromNumber(1),
                    alias: null,
                },
                amount: Long.fromNumber(100000000),
                isApproval: true,
            },
            {
                accountID: {
                    shardNum: Long.fromNumber(2),
                    realmNum: Long.fromNumber(2),
                    accountNum: Long.fromNumber(2),
                    alias: null,
                },
                amount: Long.fromNumber(-100000000),
                isApproval: false,
            },
        ]);

        expect(data.tokenTransfers.length).to.be.equal(4);
        expect(data.tokenTransfers[0]).toEqual({
            token: {
                shardNum: Long.fromNumber(1),
                realmNum: Long.fromNumber(1),
                tokenNum: Long.fromNumber(1),
            },
            expectedDecimals: { value: 11 },
            transfers: [
                {
                    accountID: {
                        shardNum: Long.fromNumber(1),
                        realmNum: Long.fromNumber(1),
                        accountNum: Long.fromNumber(1),
                        alias: null,
                    },
                    amount: Long.fromNumber(-4),
                    isApproval: true,
                },
                {
                    accountID: {
                        shardNum: Long.fromNumber(2),
                        realmNum: Long.fromNumber(2),
                        accountNum: Long.fromNumber(2),
                        alias: null,
                    },
                    amount: Long.fromNumber(-3),
                    isApproval: false,
                },
            ],
            nftTransfers: [],
        });
        expect(data.tokenTransfers[1]).toEqual({
            token: {
                shardNum: Long.fromNumber(2),
                realmNum: Long.fromNumber(2),
                tokenNum: Long.fromNumber(2),
            },
            expectedDecimals: { value: 10 },
            transfers: [
                {
                    accountID: {
                        shardNum: Long.fromNumber(3),
                        realmNum: Long.fromNumber(3),
                        accountNum: Long.fromNumber(3),
                        alias: null,
                    },
                    amount: Long.fromNumber(2),
                    isApproval: false,
                },
                {
                    accountID: {
                        shardNum: Long.fromNumber(4),
                        realmNum: Long.fromNumber(4),
                        accountNum: Long.fromNumber(4),
                        alias: null,
                    },
                    amount: Long.fromNumber(-1),
                    isApproval: false,
                },
            ],
            nftTransfers: [],
        });
        expect(data.tokenTransfers[2]).toEqual({
            token: {
                shardNum: Long.fromNumber(3),
                realmNum: Long.fromNumber(3),
                tokenNum: Long.fromNumber(3),
            },
            expectedDecimals: null,
            transfers: [],
            nftTransfers: [
                {
                    senderAccountID: {
                        shardNum: Long.fromNumber(1),
                        realmNum: Long.fromNumber(1),
                        accountNum: Long.fromNumber(1),
                        alias: null,
                    },
                    receiverAccountID: {
                        shardNum: Long.fromNumber(2),
                        realmNum: Long.fromNumber(2),
                        accountNum: Long.fromNumber(2),
                        alias: null,
                    },
                    serialNumber: serialNum1,
                    isApproval: false,
                },
                {
                    senderAccountID: {
                        shardNum: Long.fromNumber(2),
                        realmNum: Long.fromNumber(2),
                        accountNum: Long.fromNumber(2),
                        alias: null,
                    },
                    receiverAccountID: {
                        shardNum: Long.fromNumber(1),
                        realmNum: Long.fromNumber(1),
                        accountNum: Long.fromNumber(1),
                        alias: null,
                    },
                    serialNumber: serialNum2,
                    isApproval: false,
                },
            ],
        });
        expect(data.tokenTransfers[3]).toEqual({
            token: {
                shardNum: Long.fromNumber(4),
                realmNum: Long.fromNumber(4),
                tokenNum: Long.fromNumber(4),
            },
            expectedDecimals: null,
            transfers: [],
            nftTransfers: [
                {
                    senderAccountID: {
                        shardNum: Long.fromNumber(1),
                        realmNum: Long.fromNumber(1),
                        accountNum: Long.fromNumber(1),
                        alias: null,
                    },
                    receiverAccountID: {
                        shardNum: Long.fromNumber(3),
                        realmNum: Long.fromNumber(3),
                        accountNum: Long.fromNumber(3),
                        alias: null,
                    },
                    serialNumber: serialNum1,
                    isApproval: true,
                },
                {
                    senderAccountID: {
                        shardNum: Long.fromNumber(3),
                        realmNum: Long.fromNumber(3),
                        accountNum: Long.fromNumber(3),
                        alias: null,
                    },
                    receiverAccountID: {
                        shardNum: Long.fromNumber(1),
                        realmNum: Long.fromNumber(1),
                        accountNum: Long.fromNumber(1),
                        alias: null,
                    },
                    serialNumber: serialNum2,
                    isApproval: false,
                },
            ],
        });
    });

    it("should return hbarTransfer list", function () {
        const accountId1 = AccountId.fromString("0.0.0");
        const accountId2 = AccountId.fromString("0.0.1");
        const amount = new Hbar(1);

        const tx = new TransferTransaction()
            .addHbarTransfer(accountId1, amount.negated())
            .addHbarTransfer(accountId2, amount);

        const transfers = tx.hbarTransfersList;

        expect(transfers).to.have.lengthOf(2);

        expect(transfers[0].accountId.toString()).to.equal(
            accountId1.toString(),
        );
        expect(transfers[0].amount.toTinybars().toString()).to.equal(
            amount.negated().toTinybars().toString(),
        );
        expect(transfers[0].isApproved).to.equal(false);
        expect(transfers[0].hookCall).to.be.undefined;

        expect(transfers[1].accountId.toString()).to.equal(
            accountId2.toString(),
        );
        expect(transfers[1].amount.toTinybars().toString()).to.equal(
            amount.toTinybars().toString(),
        );
        expect(transfers[1].isApproved).to.equal(false);
        expect(transfers[1].hookCall).to.be.undefined;
    });

    describe("addApprovedHbarTransfer", function () {
        it("should mark the transfer as approved", function () {
            const transaction = new TransferTransaction()
                .addApprovedHbarTransfer(accountId1, 1)
                .addApprovedHbarTransfer(accountId2, -1);

            const transfers = transaction.hbarTransfersList;

            expect(transfers[0].isApproved).to.be.true;
            expect(transfers[1].isApproved).to.be.true;
        });
    });

    describe("transfers with hooks", function () {
        /**
         * @returns {FungibleHookCall}
         */
        function fungibleHook() {
            return new FungibleHookCall({
                hookId: Long.fromNumber(5),
                evmHookCall: new EvmHookCall({
                    data: new Uint8Array([1, 2, 3]),
                    gasLimit: Long.fromNumber(1000),
                }),
                type: FungibleHookType.PRE_TX_ALLOWANCE_HOOK,
            });
        }

        /**
         * @param {number} type
         * @returns {NftHookCall}
         */
        function nftHook(type) {
            return new NftHookCall({
                hookId: Long.fromNumber(7),
                evmHookCall: new EvmHookCall({
                    data: new Uint8Array([4, 5, 6]),
                    gasLimit: Long.fromNumber(2000),
                }),
                type,
            });
        }

        it("addHbarTransferWithHook should attach a hook to the transfer", function () {
            const hook = fungibleHook();

            const transaction =
                new TransferTransaction().addHbarTransferWithHook(
                    accountId1,
                    1,
                    hook,
                );

            const transfer = transaction.hbarTransfersList[0];

            expect(transfer.isApproved).to.be.false;
            expect(transfer.hookCall).to.be.instanceOf(FungibleHookCall);
            expect(transfer.hookCall.hookId).to.equal(hook.hookId);
            expect(transfer.hookCall.type).to.equal(hook.type);

            transaction
                .setTransactionId(new TransactionId(accountId3, timestamp1))
                .setNodeAccountIds([accountId4])
                .freeze();

            const data = transaction._makeTransactionData();

            expect(data.transfers.accountAmounts[0].preTxAllowanceHook).to.not
                .be.undefined;
        });

        it("addTokenTransferWithHook should attach a hook to the transfer", function () {
            const hook = fungibleHook();

            const transaction =
                new TransferTransaction().addTokenTransferWithHook(
                    tokenId1,
                    accountId1,
                    1,
                    hook,
                );

            const transfer = transaction._tokenTransfers[0];

            expect(transfer.isApproved).to.be.false;
            expect(transfer.hookCall).to.be.instanceOf(FungibleHookCall);
            expect(transfer.hookCall.hookId).to.equal(hook.hookId);

            transaction
                .setTransactionId(new TransactionId(accountId3, timestamp1))
                .setNodeAccountIds([accountId4])
                .freeze();

            const data = transaction._makeTransactionData();

            expect(data.tokenTransfers[0].transfers[0].preTxAllowanceHook).to
                .not.be.undefined;
        });

        it("addNftTransferWithHook should attach hooks to the transfer", function () {
            const senderHook = nftHook(NftHookType.PRE_HOOK_SENDER);
            const receiverHook = nftHook(NftHookType.PRE_POST_HOOK_RECEIVER);
            const serial = Long.fromNumber(555);

            const transaction =
                new TransferTransaction().addNftTransferWithHook(
                    new NftId(tokenId1, serial),
                    accountId1,
                    accountId2,
                    senderHook,
                    receiverHook,
                );

            const transfer = transaction._nftTransfers[0];

            expect(transfer.isApproved).to.be.false;
            expect(transfer.senderHookCall).to.be.instanceOf(NftHookCall);
            expect(transfer.senderHookCall.type).to.equal(
                NftHookType.PRE_HOOK_SENDER,
            );
            expect(transfer.receiverHookCall).to.be.instanceOf(NftHookCall);
            expect(transfer.receiverHookCall.type).to.equal(
                NftHookType.PRE_POST_HOOK_RECEIVER,
            );

            transaction
                .setTransactionId(new TransactionId(accountId3, timestamp1))
                .setNodeAccountIds([accountId4])
                .freeze();

            const data = transaction._makeTransactionData();

            expect(
                data.tokenTransfers[0].nftTransfers[0].preTxSenderAllowanceHook,
            ).to.not.be.undefined;
            expect(
                data.tokenTransfers[0].nftTransfers[0]
                    .prePostTxReceiverAllowanceHook,
            ).to.not.be.undefined;
        });
    });

    describe("merging transfers for the same account", function () {
        /**
         * @param {number} hookId
         * @returns {FungibleHookCall}
         */
        function hook(hookId) {
            return new FungibleHookCall({
                hookId: Long.fromNumber(hookId),
                evmHookCall: new EvmHookCall({
                    data: new Uint8Array([1, 2, 3]),
                    gasLimit: Long.fromNumber(1000),
                }),
                type: FungibleHookType.PRE_TX_ALLOWANCE_HOOK,
            });
        }

        it("keeps the hook when a hbar transfer with a hook merges into a plain one", function () {
            const transaction = new TransferTransaction()
                .addHbarTransfer(accountId1, -10)
                .addHbarTransferWithHook(accountId1, -5, hook(5))
                .addHbarTransfer(accountId2, 15);

            const transfer = transaction.hbarTransfersList[0];
            expect(transfer.amount.toTinybars().toString()).to.equal(
                new Hbar(-15).toTinybars().toString(),
            );
            expect(transfer.hookCall).to.be.instanceOf(FungibleHookCall);
            expect(transfer.hookCall.hookId.toString()).to.equal("5");

            transaction
                .setTransactionId(new TransactionId(accountId3, timestamp1))
                .setNodeAccountIds([accountId4])
                .freeze();

            const data = transaction._makeTransactionData();
            expect(data.transfers.accountAmounts[0].preTxAllowanceHook).to.not
                .be.undefined;
        });

        it("keeps the hook when a plain hbar transfer merges into one with a hook", function () {
            const transaction = new TransferTransaction()
                .addHbarTransferWithHook(accountId1, -10, hook(5))
                .addHbarTransfer(accountId1, -5);

            const transfer = transaction.hbarTransfersList[0];
            expect(transfer.amount.toTinybars().toString()).to.equal(
                new Hbar(-15).toTinybars().toString(),
            );
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });

        it("keeps the approval when an approved hbar transfer merges into a plain one", function () {
            const transaction = new TransferTransaction()
                .addHbarTransfer(accountId1, -10)
                .addApprovedHbarTransfer(accountId1, -5);

            expect(transaction.hbarTransfersList).to.have.lengthOf(1);
            expect(transaction.hbarTransfersList[0].isApproved).to.be.true;
        });

        it("keeps the approval when a plain hbar transfer merges into an approved one", function () {
            const transaction = new TransferTransaction()
                .addApprovedHbarTransfer(accountId1, -10)
                .addHbarTransfer(accountId1, -5);

            expect(transaction.hbarTransfersList[0].isApproved).to.be.true;
        });

        it("keeps the hook when a token transfer with a hook merges into a plain one", function () {
            const transaction = new TransferTransaction()
                .addTokenTransfer(tokenId1, accountId1, -10)
                .addTokenTransferWithHook(tokenId1, accountId1, -5, hook(5));

            const transfer = transaction._tokenTransfers[0];
            expect(transaction._tokenTransfers).to.have.lengthOf(1);
            expect(transfer.amount.toString()).to.equal("-15");
            expect(transfer.hookCall).to.be.instanceOf(FungibleHookCall);
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });

        it("keeps the hook when a plain token transfer merges into one with a hook", function () {
            const transaction = new TransferTransaction()
                .addTokenTransferWithHook(tokenId1, accountId1, -10, hook(5))
                .addTokenTransfer(tokenId1, accountId1, -5);

            const transfer = transaction._tokenTransfers[0];
            expect(transfer.amount.toString()).to.equal("-15");
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });

        it("keeps the approval when an approved token transfer merges into a plain one", function () {
            const transaction = new TransferTransaction()
                .addTokenTransfer(tokenId1, accountId1, -10)
                .addApprovedTokenTransfer(tokenId1, accountId1, -5);

            expect(transaction._tokenTransfers).to.have.lengthOf(1);
            expect(transaction._tokenTransfers[0].isApproved).to.be.true;
        });

        it("keeps the approval when a plain token transfer merges into an approved one", function () {
            const transaction = new TransferTransaction()
                .addApprovedTokenTransfer(tokenId1, accountId1, -10)
                .addTokenTransfer(tokenId1, accountId1, -5);

            expect(transaction._tokenTransfers[0].isApproved).to.be.true;
        });

        it("merges hbar transfers that carry the same hook", function () {
            const transaction = new TransferTransaction()
                .addHbarTransferWithHook(accountId1, -10, hook(5))
                .addHbarTransferWithHook(accountId1, -5, hook(5));

            const transfer = transaction.hbarTransfersList[0];
            expect(transaction.hbarTransfersList).to.have.lengthOf(1);
            expect(transfer.amount.toTinybars().toString()).to.equal(
                new Hbar(-15).toTinybars().toString(),
            );
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });

        it("throws when merging hbar transfers with different hooks", function () {
            const transaction =
                new TransferTransaction().addHbarTransferWithHook(
                    accountId1,
                    -10,
                    hook(5),
                );

            expect(() =>
                transaction.addHbarTransferWithHook(accountId1, -5, hook(6)),
            ).to.throw(/conflicting hooks/);

            // The failed merge must not change the existing transfer.
            const transfer = transaction.hbarTransfersList[0];
            expect(transfer.amount.toTinybars().toString()).to.equal(
                new Hbar(-10).toTinybars().toString(),
            );
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });

        it("throws when merging token transfers with different hooks", function () {
            const transaction =
                new TransferTransaction().addTokenTransferWithHook(
                    tokenId1,
                    accountId1,
                    -10,
                    hook(5),
                );

            expect(() =>
                transaction.addTokenTransferWithHook(
                    tokenId1,
                    accountId1,
                    -5,
                    hook(6),
                ),
            ).to.throw(/conflicting hooks/);

            const transfer = transaction._tokenTransfers[0];
            expect(transfer.amount.toString()).to.equal("-10");
            expect(transfer.hookCall.hookId.toString()).to.equal("5");
        });
    });

    describe("mixed token and NFT transfers", function () {
        const sender1 = new AccountId(0, 0, 100);
        const sender2 = new AccountId(0, 0, 101);
        const receiver1 = new AccountId(0, 0, 102);
        const receiver2 = new AccountId(0, 0, 103);

        const makeTransaction = (nftTransfers) => {
            const transaction = new TransferTransaction()
                .addTokenTransfer(new TokenId(0, 0, 9), sender1, -5)
                .addTokenTransfer(new TokenId(0, 0, 9), receiver1, 5);

            for (const [token, serial, sender, receiver] of nftTransfers) {
                transaction.addNftTransfer(
                    new NftId(new TokenId(0, 0, token), serial),
                    sender,
                    receiver,
                );
            }

            return transaction;
        };

        const listTransfers = (transaction) =>
            transaction
                ._makeTransactionData()
                .tokenTransfers.map(({ token, transfers, nftTransfers }) => ({
                    token: token.tokenNum.toNumber(),
                    amounts: transfers.map(({ amount }) => amount.toNumber()),
                    nfts: nftTransfers.map((nft) => [
                        nft.serialNumber.toNumber(),
                        nft.senderAccountID.accountNum.toNumber(),
                        nft.receiverAccountID.accountNum.toNumber(),
                    ]),
                }));

        it("should list each token once when NFT serials interleave", function () {
            const transaction = makeTransaction([
                [1, 45, sender1, receiver1],
                [1, 44, sender1, receiver1],
                [2, 44, sender1, receiver1],
            ]);

            expect(listTransfers(transaction)).to.deep.equal([
                {
                    token: 1,
                    amounts: [],
                    nfts: [
                        [44, 100, 102],
                        [45, 100, 102],
                    ],
                },
                { token: 2, amounts: [], nfts: [[44, 100, 102]] },
                { token: 9, amounts: [-5, 5], nfts: [] },
            ]);
        });

        it("should list each token once when an NFT token has two senders", function () {
            const transaction = makeTransaction([
                [1, 1, sender1, receiver1],
                [2, 2, sender1, receiver1],
                [1, 3, sender2, receiver1],
            ]);

            expect(listTransfers(transaction)).to.deep.equal([
                {
                    token: 1,
                    amounts: [],
                    nfts: [
                        [1, 100, 102],
                        [3, 101, 102],
                    ],
                },
                { token: 2, amounts: [], nfts: [[2, 100, 102]] },
                { token: 9, amounts: [-5, 5], nfts: [] },
            ]);
        });

        it("should list each token once when an NFT token has two receivers", function () {
            const transaction = makeTransaction([
                [1, 1, sender1, receiver1],
                [2, 2, sender1, receiver1],
                [1, 3, sender1, receiver2],
            ]);

            expect(listTransfers(transaction)).to.deep.equal([
                {
                    token: 1,
                    amounts: [],
                    nfts: [
                        [1, 100, 102],
                        [3, 100, 103],
                    ],
                },
                { token: 2, amounts: [], nfts: [[2, 100, 102]] },
                { token: 9, amounts: [-5, 5], nfts: [] },
            ]);
        });
    });

    describe("_validateChecksums", function () {
        let mainnet, testnet;

        beforeEach(function () {
            mainnet = Client.forMainnet({ scheduleNetworkUpdate: false });
            testnet = Client.forTestnet({ scheduleNetworkUpdate: false });
        });

        afterEach(function () {
            mainnet.close();
            testnet.close();
        });

        /**
         * 0.0.123-vfmkw has the mainnet checksum
         *
         * @returns {AccountId}
         */
        function checksummedAccountId() {
            const accountId = new AccountId(0, 0, 123);
            accountId._checksum = "vfmkw";
            return accountId;
        }

        it("should check the hbar transfer checksums against the client's network", function () {
            const transaction = new TransferTransaction().addHbarTransfer(
                checksummedAccountId(),
                1,
            );

            expect(() =>
                transaction._validateChecksums(mainnet),
            ).to.not.throw();
            expect(() => transaction._validateChecksums(testnet)).to.throw(
                BadEntityIdError,
            );
        });

        it("should check the token transfer checksums against the client's network", function () {
            const tokenId = new TokenId(0, 0, 123);
            tokenId._checksum = "vfmkw";

            const transaction = new TransferTransaction().addTokenTransfer(
                tokenId,
                checksummedAccountId(),
                1,
            );

            expect(() =>
                transaction._validateChecksums(mainnet),
            ).to.not.throw();
            expect(() => transaction._validateChecksums(testnet)).to.throw(
                BadEntityIdError,
            );
        });

        it("should check the nft transfer checksums against the client's network", function () {
            const tokenId = new TokenId(0, 0, 123);
            tokenId._checksum = "vfmkw";

            const transaction = new TransferTransaction().addNftTransfer(
                new NftId(tokenId, Long.fromNumber(1)),
                checksummedAccountId(),
                checksummedAccountId(),
            );

            expect(() =>
                transaction._validateChecksums(mainnet),
            ).to.not.throw();
            expect(() => transaction._validateChecksums(testnet)).to.throw(
                BadEntityIdError,
            );
        });
    });

    describe("_execute", function () {
        it("should call crypto.cryptoTransfer() with the request", async function () {
            const request = {};
            const response = {};
            const calls = [];
            const channel = {
                crypto: {
                    cryptoTransfer: (arg) => {
                        calls.push(arg);
                        return Promise.resolve(response);
                    },
                },
            };

            expect(
                await new TransferTransaction()._execute(channel, request),
            ).to.equal(response);
            expect(calls).to.deep.equal([request]);
        });
    });

    describe("_getLogId", function () {
        it("should include the class name and valid start", function () {
            const transaction = new TransferTransaction()
                .setTransactionId(new TransactionId(accountId3, timestamp1))
                .setNodeAccountIds([accountId4])
                .freeze();

            expect(transaction._getLogId()).to.equal(
                `TransferTransaction:${timestamp1.toString()}`,
            );
        });
    });

    describe("constructor", function () {
        it("should start without any transfers", function () {
            const transaction = new TransferTransaction();

            expect(transaction.hbarTransfersList).to.have.lengthOf(0);
            expect(transaction.hbarTransfers.size).to.equal(0);
            expect(transaction._tokenTransfers).to.have.lengthOf(0);
            expect(transaction._nftTransfers).to.have.lengthOf(0);
        });

        it("should set the hbar transfers from props", function () {
            const transaction = new TransferTransaction({
                hbarTransfers: [
                    { accountId: accountId1, amount: new Hbar(1) },
                    { accountId: accountId2, amount: new Hbar(-1) },
                ],
            });

            expect(
                transaction.hbarTransfers
                    .get(accountId1)
                    .toTinybars()
                    .toNumber(),
            ).to.equal(100000000);
            expect(
                transaction.hbarTransfers
                    .get(accountId2)
                    .toTinybars()
                    .toNumber(),
            ).to.equal(-100000000);
            expect(transaction.hbarTransfers.size).to.equal(2);
        });
    });
});
