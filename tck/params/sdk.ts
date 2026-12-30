export interface SdkSetupParams {
    readonly operatorAccountId: string;
    readonly operatorPrivateKey: string;
    readonly nodeIp?: string;
    readonly nodeAccountId?: string;
    readonly mirrorNetworkIp?: string;
    /**
     * Absolute mirror node REST base URL. When set, every mirror REST call
     * goes to it as given, with no port mapping and no scheme guessing.
     */
    readonly mirrorNodeRestUrl?: string;
    readonly sessionId?: string;
}

type RpcMethod = {
    readonly name: string;
    readonly param: any;
};

export interface RpcMethodParams {
    readonly callClass: string;
    readonly methods: RpcMethod[];
    readonly sessionId?: string;
}
