import {
    AssessedCustomFee,
    FileId,
    ScheduleId,
    EvmAddress,
    PublicKey,
    TransactionReceipt,
    TransactionRecord,
    AccountId,
    TokenId,
} from "../../src/index.js";
import PendingAirdropRecord from "../../src/token/PendingAirdropRecord.js";
import PendingAirdropId from "../../src/token/PendingAirdropId.js";
import TokenTransfer from "../../src/token/TokenTransfer.js";
import TokenAssociation from "../../src/token/TokenAssociation.js";
import TokenTransferMap from "../../src/account/TokenTransferMap.js";
import TokenNFTTransferMap from "../../src/account/TokenNftTransferMap.js";
import * as hex from "../../src/encoding/hex.js";
import Long from "long";
import BigNumber from "bignumber.js";

const HEX_BYTES =
    "1ad5010a2f0816120318de092a260a110801100c1a0b0880ae99a4ffffffffff0112110801100f1a0b08c0bd98a4ffffffffff011230cac44f2db045ba441f3fbc295217f2eb0f956293d28b3401578f6160e66f4e47ea87952d91c4b1cb5bda6447823b979a1a0c08f3fcb495061083d9be900322130a0c08e8fcb495061098f09cf201120318850930bee8f01352480a090a02180510d0df82010a090a02186210f08dff1e0a0a0a0318a00610def1ef030a0a0a0318a10610def1ef030a0b0a0318850910fbf8b7e1070a0b0a0318de091080a8d6b907";

describe("TransactionRecord", function () {
    it("[from|to]Bytes()", function () {
        const record = TransactionRecord.fromBytes(hex.decode(HEX_BYTES));
        expect(hex.encode(record.toBytes())).to.equal(HEX_BYTES);
    });

    it("toJSON()", function () {
        const record = TransactionRecord.fromBytes(hex.decode(HEX_BYTES));
        const accID = AccountId.fromString("0.0.1246");
        const tokenID = TokenId.fromString("0.0.123");

        const tokenTransferMap = new TokenTransferMap();
        tokenTransferMap.__set(tokenID, accID, 789);

        const nftTransferMap = new TokenNFTTransferMap();
        nftTransferMap.__set(tokenID, {
            sender: accID,
            recipient: accID,
            serial: 123,
            isApproved: true,
        });

        const assessedCustomFee = new AssessedCustomFee({
            tokenId: tokenID,
            feeCollectorAccountId: accID,
            amount: 789,
            payerAccountIds: [accID],
        });

        const tokenAssociation = new TokenAssociation({
            tokenId: tokenID,
            accountId: accID,
        });

        const tokenTransfer = new TokenTransfer({
            tokenId: tokenID,
            accountId: accID,
            amount: 789,
        });

        const newRecord = new TransactionRecord({
            ...record,
            transactionMemo: "test",
            tokenTransfers: tokenTransferMap,
            nftTransfers: nftTransferMap,
            parentConsensusTimestamp: record.consensusTimestamp,
            aliasKey: PublicKey.fromString(
                "302a300506032b6570032100d7366c45e4d2f1a6c1d9af054f5ef8edc0b8d3875ba5d08a7f2e81ee8876e9e8",
            ),
            ethereumHash: Uint8Array.from([1, 2, 3, 4]),
            paidStakingRewards: record.transfers,
            prngBytes: Uint8Array.from([1, 2, 3, 4]),
            prngNumber: 123,
            evmAddress: EvmAddress.fromString(
                "0xA4B3cD9E8F127bF6E6c42D7a1cF92b3E5a6789AB",
            ),
            scheduleRef: ScheduleId.fromString("0.0.123"),
            assessedCustomFees: [assessedCustomFee],
            automaticTokenAssociations: [tokenAssociation],
            tokenTransfersList: [tokenTransfer],
        });

        const expectedJSON = JSON.parse(
            `{"receipt":{"status":"SUCCESS","accountId":"0.0.1246","fileId":null,"filedId":null,"contractId":null,"topicId":null,"tokenId":null,"scheduleId":null,"exchangeRate":{"hbars":1,"cents":12,"expirationTime":"1963-11-25T17:31:44.000Z","exchangeRateInCents":12},"nextExchangeRate":{"hbars":1,"cents":15,"expirationTime":"1963-11-25T13:31:44.000Z","exchangeRateInCents":15},"topicSequenceNumber":"0","topicRunningHash":"","totalSupply":"0","scheduledTransactionId":null,"serials":[],"duplicates":[],"children":[],"registeredNodeId":null,"nodeId":"0","topicRunningHashVersion":"0","blockNumber":null},"transactionHash":"cac44f2db045ba441f3fbc295217f2eb0f956293d28b3401578f6160e66f4e47ea87952d91c4b1cb5bda6447823b979a","consensusTimestamp":"2022-06-18T02:54:43.839Z","transactionId":"0.0.1157@1655520872.507983896","transactionMemo":"test","transactionFee":"41694270","transfers":[{"accountId":"0.0.5","amount":"1071080","isApproved":false},{"accountId":"0.0.98","amount":"32498552","isApproved":false},{"accountId":"0.0.800","amount":"4062319","isApproved":false},{"accountId":"0.0.801","amount":"4062319","isApproved":false},{"accountId":"0.0.1157","amount":"-1041694270","isApproved":false},{"accountId":"0.0.1246","amount":"1000000000","isApproved":false}],"tokenTransfers":{"0.0.123":{"0.0.1246":"789"}},"tokenTransfersList":[{"tokenId":"0.0.123","accountId":"0.0.1246","amount":"789"}],"scheduleRef":"0.0.123","assessedCustomFees":[{"feeCollectorAccountId":"0.0.1246","tokenId":"0.0.123","amount":"789","payerAccountIds":["0.0.1246"]}],"nftTransfers":{"0.0.123":[{"sender":"0.0.1246","recipient":"0.0.1246","serial":123,"isApproved":true}]},"automaticTokenAssociations":[{"accountId":"0.0.1246","tokenId":"0.0.123"}],"parentConsensusTimestamp":"2022-06-18T02:54:43.839Z","aliasKey":"302a300506032b6570032100d7366c45e4d2f1a6c1d9af054f5ef8edc0b8d3875ba5d08a7f2e81ee8876e9e8","duplicates":[],"children":[],"ethereumHash":"01020304","paidStakingRewards":[{"accountId":"0.0.5","amount":"1071080","isApproved":false},{"accountId":"0.0.98","amount":"32498552","isApproved":false},{"accountId":"0.0.800","amount":"4062319","isApproved":false},{"accountId":"0.0.801","amount":"4062319","isApproved":false},{"accountId":"0.0.1157","amount":"-1041694270","isApproved":false},{"accountId":"0.0.1246","amount":"1000000000","isApproved":false}],"prngBytes":"01020304","prngNumber":123,"evmAddress":"a4b3cd9e8f127bf6e6c42d7a1cf92b3e5a6789ab","highVolumePricingMultiplier":"0"}`,
        );
        const actualJSON = JSON.parse(JSON.stringify(newRecord));

        expect(actualJSON).to.deep.equal(expectedJSON);
    });

    it("toJSON() includes the receipt file ID as fileId and the deprecated filedId", function () {
        const record = TransactionRecord.fromBytes(hex.decode(HEX_BYTES));
        const receipt = new TransactionReceipt({
            ...record.receipt,
            fileId: FileId.fromString("0.0.1234"),
        });
        const recordWithFile = new TransactionRecord({ ...record, receipt });

        const json = recordWithFile.toJSON();
        expect(json.receipt.fileId).to.equal("0.0.1234");
        expect(json.receipt.filedId).to.equal("0.0.1234");
    });

    it("should handle AssessedCustomFee with BigNumber amount", function () {
        const tokenID = TokenId.fromString("0.0.123");
        const accID = AccountId.fromString("0.0.1246");
        const amount = new BigNumber("1000.5");

        const assessedCustomFee = new AssessedCustomFee({
            tokenId: tokenID,
            feeCollectorAccountId: accID,
            amount: amount,
            payerAccountIds: [accID],
        });

        expect(assessedCustomFee.tokenId.toString()).to.equal(
            tokenID.toString(),
        );
        expect(assessedCustomFee.feeCollectorAccountId.toString()).to.equal(
            accID.toString(),
        );
        expect(assessedCustomFee.amount.toString()).to.equal("1000");
        expect(assessedCustomFee.payerAccountIds[0].toString()).to.equal(
            accID.toString(),
        );
    });

    it("should handle AssessedCustomFee with bigint amount", function () {
        const tokenID = TokenId.fromString("0.0.123");
        const accID = AccountId.fromString("0.0.1246");
        const amount = 2000n;

        const assessedCustomFee = new AssessedCustomFee({
            tokenId: tokenID,
            feeCollectorAccountId: accID,
            amount: amount,
            payerAccountIds: [accID],
        });

        expect(assessedCustomFee.tokenId.toString()).to.equal(
            tokenID.toString(),
        );
        expect(assessedCustomFee.feeCollectorAccountId.toString()).to.equal(
            accID.toString(),
        );
        expect(assessedCustomFee.amount.toString()).to.equal("2000");
        expect(assessedCustomFee.payerAccountIds[0].toString()).to.equal(
            accID.toString(),
        );
    });

    it("should handle AssessedCustomFee with Long amount", function () {
        const tokenID = TokenId.fromString("0.0.123");
        const accID = AccountId.fromString("0.0.1246");
        const amount = Long.fromNumber(3000);

        const assessedCustomFee = new AssessedCustomFee({
            tokenId: tokenID,
            feeCollectorAccountId: accID,
            amount: amount,
            payerAccountIds: [accID],
        });

        expect(assessedCustomFee.tokenId.toString()).to.equal(
            tokenID.toString(),
        );
        expect(assessedCustomFee.feeCollectorAccountId.toString()).to.equal(
            accID.toString(),
        );
        expect(assessedCustomFee.amount.equals(amount)).to.be.true;
        expect(assessedCustomFee.payerAccountIds[0].toString()).to.equal(
            accID.toString(),
        );
    });

    it("should handle PendingAirdropRecord with BigNumber amount", function () {
        const airdropId = new PendingAirdropId({
            senderAccountId: AccountId.fromString("0.0.1"),
            tokenId: TokenId.fromString("0.0.123"),
            receiverAccountId: AccountId.fromString("0.0.2"),
        });
        const amount = new BigNumber("5000.7");

        const pendingAirdropRecord = new PendingAirdropRecord({
            airdropId: airdropId,
            amount: amount,
        });

        expect(pendingAirdropRecord.airdropId.toString()).to.equal(
            airdropId.toString(),
        );
        expect(pendingAirdropRecord.amount.toString()).to.equal("5000");
    });

    it("should handle PendingAirdropRecord with bigint amount", function () {
        const airdropId = new PendingAirdropId({
            senderAccountId: AccountId.fromString("0.0.1"),
            tokenId: TokenId.fromString("0.0.123"),
            receiverAccountId: AccountId.fromString("0.0.2"),
        });
        const amount = 6000n;

        const pendingAirdropRecord = new PendingAirdropRecord({
            airdropId: airdropId,
            amount: amount,
        });

        expect(pendingAirdropRecord.airdropId.toString()).to.equal(
            airdropId.toString(),
        );
        expect(pendingAirdropRecord.amount.toString()).to.equal("6000");
    });

    it("should handle PendingAirdropRecord with Long amount", function () {
        const airdropId = new PendingAirdropId({
            senderAccountId: AccountId.fromString("0.0.1"),
            tokenId: TokenId.fromString("0.0.123"),
            receiverAccountId: AccountId.fromString("0.0.2"),
        });
        const amount = Long.fromNumber(7000);

        const pendingAirdropRecord = new PendingAirdropRecord({
            airdropId: airdropId,
            amount: amount,
        });

        expect(pendingAirdropRecord.airdropId.toString()).to.equal(
            airdropId.toString(),
        );
        expect(pendingAirdropRecord.amount.equals(amount)).to.be.true;
    });

    it("should handle PendingAirdropRecord with number amount", function () {
        const airdropId = new PendingAirdropId({
            senderAccountId: AccountId.fromString("0.0.1"),
            tokenId: TokenId.fromString("0.0.123"),
            receiverAccountId: AccountId.fromString("0.0.2"),
        });
        const amount = 8000;

        const pendingAirdropRecord = new PendingAirdropRecord({
            airdropId: airdropId,
            amount: amount,
        });

        expect(pendingAirdropRecord.airdropId.toString()).to.equal(
            airdropId.toString(),
        );
        expect(pendingAirdropRecord.amount.toNumber()).to.equal(amount);
    });
});
