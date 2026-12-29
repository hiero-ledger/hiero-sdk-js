import {
    AccountId,
    ContractId,
    ExchangeRate,
    ExchangeRates,
    FileId,
    ScheduleId,
    Status,
    Timestamp,
    TokenId,
    TopicId,
    TransactionId,
    TransactionReceipt,
} from "../../src/index.js";
import Long from "long";
import * as HieroProto from "@hiero-ledger/proto";

describe("TransactionReceipt", function () {
    it("[from|to]Bytes()", function () {
        const status = Status.Ok;
        const accountId = AccountId.fromString("0.0.1");
        const fileId = FileId.fromString("0.0.2");
        const contractId = ContractId.fromString("0.0.3");
        const topicId = TopicId.fromString("0.0.3");
        const tokenId = TokenId.fromString("0.0.4");
        const scheduleId = ScheduleId.fromString("0.0.5");
        const exchangeRate = new ExchangeRate({
            hbars: 3,
            cents: 4,
            expirationTime: new Date(5),
        });
        const nextExchangeRate = new ExchangeRate({
            hbars: 6,
            cents: 7,
            expirationTime: new Date(8),
        });
        const exchangeRateSet = new ExchangeRates({
            currentRate: exchangeRate,
            nextRate: nextExchangeRate,
        });

        const topicSequenceNumber = Long.fromNumber(9);
        const topicRunningHash = new Uint8Array([10]);
        const totalSupply = Long.fromNumber(11);
        const scheduledTransactionId = TransactionId.withValidStart(
            AccountId.fromString("0.0.12"),
            new Timestamp(13, 14),
        );
        const serials = [Long.fromNumber(15)];
        const registeredNodeId = Long.fromNumber(16, true);
        const topicRunningHashVersion = Long.fromNumber(3, true);
        const blockNumber = Long.fromNumber(17, true);

        const receipt = TransactionReceipt.fromBytes(
            new TransactionReceipt({
                status,
                accountId,
                fileId,
                contractId,
                topicId,
                tokenId,
                scheduleId,
                exchangeRate,
                nextExchangeRate,
                topicSequenceNumber,
                topicRunningHash,
                totalSupply,
                scheduledTransactionId,
                serials,
                duplicates: [],
                children: [],
                registeredNodeId,
                topicRunningHashVersion,
                blockNumber,
            }).toBytes(),
        )._toProtobuf();

        expect(receipt.receipt.status).to.deep.equal(status._code);
        expect(receipt.receipt.accountID).to.deep.equal(
            accountId._toProtobuf(),
        );
        expect(receipt.receipt.contractID).to.deep.equal(
            contractId._toProtobuf(),
        );
        expect(receipt.receipt.fileID).to.deep.equal(fileId._toProtobuf());
        expect(receipt.receipt.scheduleID).to.deep.equal(
            scheduleId._toProtobuf(),
        );
        expect(receipt.receipt.tokenID).to.deep.equal(tokenId._toProtobuf());
        expect(receipt.receipt.topicID).to.deep.equal(topicId._toProtobuf());
        expect(receipt.receipt.topicRunningHash).to.deep.equal(
            topicRunningHash,
        );
        expect(receipt.receipt.topicSequenceNumber).to.deep.equal(
            topicSequenceNumber,
        );
        expect(receipt.receipt.exchangeRate).to.deep.equal(
            exchangeRateSet._toProtobuf(),
        );
        expect(receipt.receipt.scheduledTransactionID).to.deep.equal(
            scheduledTransactionId._toProtobuf(),
        );
        expect(receipt.receipt.serialNumbers).to.deep.equal(serials);
        expect(receipt.receipt.newTotalSupply).to.deep.equal(totalSupply);
        expect(receipt.receipt.registeredNodeId.toString()).to.equal(
            registeredNodeId.toString(),
        );
        expect(receipt.receipt.topicRunningHashVersion.toString()).to.equal(
            topicRunningHashVersion.toString(),
        );
        expect(receipt.receipt.blockNumber.value.toString()).to.equal(
            blockNumber.toString(),
        );
        expect(receipt.duplicateTransactionReceipts).to.deep.equal([]);
        expect(receipt.childTransactionReceipts).to.deep.equal([]);
    });

    it("toJSON()", function () {
        const status = Status.Ok;
        const accountId = AccountId.fromString("0.0.1");
        const fileId = FileId.fromString("0.0.2");
        const contractId = ContractId.fromString("0.0.3");
        const topicId = TopicId.fromString("0.0.3");
        const tokenId = TokenId.fromString("0.0.4");
        const scheduleId = ScheduleId.fromString("0.0.5");
        const exchangeRate = new ExchangeRate({
            hbars: 6,
            cents: 7,
            expirationTime: new Date(Date.parse("1973-11-25T17:31:44.000Z")),
        });
        const nextExchangeRate = new ExchangeRate({
            hbars: 2,
            cents: 1,
            expirationTime: new Date(Date.parse("1973-11-25T17:31:44.000Z")),
        });
        const topicSequenceNumber = Long.fromNumber(9);
        const topicRunningHash = new Uint8Array([10]);
        const totalSupply = Long.fromNumber(11);
        const scheduledTransactionId = TransactionId.withValidStart(
            AccountId.fromString("0.0.12"),
            new Timestamp(13, 14),
        );
        const serials = [Long.fromNumber(15)];
        const registeredNodeId = Long.fromNumber(16, true);
        const nodeId = Long.fromNumber(1234);
        const topicRunningHashVersion = Long.fromNumber(3, true);
        const blockNumber = Long.fromNumber(42, true);

        const receipt = new TransactionReceipt({
            status,
            accountId,
            fileId,
            contractId,
            topicId,
            tokenId,
            scheduleId,
            exchangeRate,
            nextExchangeRate,
            topicSequenceNumber,
            topicRunningHash,
            totalSupply,
            scheduledTransactionId,
            serials,
            duplicates: [],
            children: [],
            registeredNodeId,
            nodeId,
            topicRunningHashVersion,
            blockNumber,
        });
        const child = new TransactionReceipt({
            status,
            accountId,
            fileId,
            contractId,
            topicId,
        });
        receipt.children.push(child);
        receipt.duplicates.push(child);

        const expectedJSON = JSON.parse(
            `{"status":"OK","accountId":"0.0.1","fileId":"0.0.2","filedId":"0.0.2","contractId":"0.0.3","topicId":"0.0.3","tokenId":"0.0.4","scheduleId":"0.0.5","exchangeRate":{"hbars":6,"cents":7,"expirationTime":"1973-11-25T17:31:44.000Z","exchangeRateInCents":1.1666666666666667},"nextExchangeRate":{"hbars":2,"cents":1,"expirationTime":"1973-11-25T17:31:44.000Z","exchangeRateInCents":0.5},"topicSequenceNumber":"9","topicRunningHash":"0a","totalSupply":"11","scheduledTransactionId":"0.0.12@13.000000014","serials":["15"],"duplicates":[{"status":"OK","accountId":"0.0.1","fileId":"0.0.2","filedId":"0.0.2","contractId":"0.0.3","topicId":"0.0.3","tokenId":null,"scheduleId":null,"exchangeRate":null,"nextExchangeRate":null,"topicSequenceNumber":null,"topicRunningHash":null,"totalSupply":null,"scheduledTransactionId":null,"serials":[],"duplicates":[],"children":[],"registeredNodeId":null,"nodeId":null,"topicRunningHashVersion":null,"blockNumber":null}],"children":[{"status":"OK","accountId":"0.0.1","fileId":"0.0.2","filedId":"0.0.2","contractId":"0.0.3","topicId":"0.0.3","tokenId":null,"scheduleId":null,"exchangeRate":null,"nextExchangeRate":null,"topicSequenceNumber":null,"topicRunningHash":null,"totalSupply":null,"scheduledTransactionId":null,"serials":[],"duplicates":[],"children":[],"registeredNodeId":null,"nodeId":null,"topicRunningHashVersion":null,"blockNumber":null}],"registeredNodeId":"16","nodeId":"1234","topicRunningHashVersion":"3","blockNumber":"42"}`,
        );

        const resultJSON = JSON.parse(JSON.stringify(receipt));
        expect(resultJSON).to.deep.equal(expectedJSON);
    });

    it("reads topicRunningHashVersion and blockNumber from protobuf bytes", function () {
        const bytes = HieroProto.proto.TransactionGetReceiptResponse.encode({
            receipt: {
                status: HieroProto.proto.ResponseCodeEnum.SUCCESS,
                topicID: { shardNum: 0, realmNum: 0, topicNum: 1234 },
                topicSequenceNumber: Long.fromNumber(7),
                topicRunningHash: new Uint8Array(48).fill(1),
                topicRunningHashVersion: Long.fromNumber(3),
                blockNumber: { value: Long.fromNumber(98765) },
            },
        }).finish();

        const receipt = TransactionReceipt.fromBytes(bytes);
        expect(receipt.topicRunningHashVersion.toString()).to.equal("3");
        expect(receipt.blockNumber.toString()).to.equal("98765");
        expect(receipt.toJSON().topicRunningHashVersion).to.equal("3");
        expect(receipt.toJSON().blockNumber).to.equal("98765");

        const decoded = HieroProto.proto.TransactionGetReceiptResponse.decode(
            receipt.toBytes(),
        ).receipt;
        expect(decoded.topicRunningHashVersion.toString()).to.equal("3");
        expect(decoded.blockNumber.value.toString()).to.equal("98765");
    });

    it("leaves blockNumber null when the receipt has none", function () {
        const bytes = HieroProto.proto.TransactionGetReceiptResponse.encode({
            receipt: { status: HieroProto.proto.ResponseCodeEnum.SUCCESS },
        }).finish();

        const receipt = TransactionReceipt.fromBytes(bytes);
        expect(receipt.blockNumber).to.be.null;
        expect(receipt.toJSON().blockNumber).to.be.null;
        expect(
            HieroProto.proto.TransactionGetReceiptResponse.decode(
                receipt.toBytes(),
            ).receipt.blockNumber,
        ).to.be.null;
    });

    it("toJSON() with missing fields", function () {
        const status = Status.Ok;
        const receipt = new TransactionReceipt({
            status,
        });

        const expectedJSON = `{"status":"OK","accountId":null,"fileId":null,"filedId":null,"contractId":null,"topicId":null,"tokenId":null,"scheduleId":null,"exchangeRate":null,"nextExchangeRate":null,"topicSequenceNumber":null,"topicRunningHash":null,"totalSupply":null,"scheduledTransactionId":null,"serials":[],"duplicates":[],"children":[],"registeredNodeId":null,"nodeId":null,"topicRunningHashVersion":null,"blockNumber":null}`;
        const expectedJSONParsed = JSON.parse(expectedJSON);

        const resultJSON = JSON.parse(JSON.stringify(receipt));
        expect(resultJSON).to.deep.equal(expectedJSONParsed);
    });
});
