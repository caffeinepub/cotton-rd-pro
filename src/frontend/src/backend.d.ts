import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface CottonScan {
    id: bigint;
    plusBValue: number;
    rdValue: number;
    note: string;
    grade: string;
    timestamp: bigint;
}
export interface backendInterface {
    addScan(id: bigint, timestamp: bigint, rdValue: number, plusBValue: number, grade: string, note: string): Promise<void>;
    clearAllScans(): Promise<void>;
    deleteScan(id: bigint): Promise<void>;
    getAllScans(): Promise<Array<CottonScan>>;
}
