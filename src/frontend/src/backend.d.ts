import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface AppUser {
    id: bigint;
    pin: string;
    name: string;
    createdAt: bigint;
    isAdmin: boolean;
}
export interface UserProfile {
    userId: bigint;
    name: string;
}
export interface CottonScan {
    id: bigint;
    plusBValue: number;
    userId: bigint;
    rdValue: number;
    note: string;
    prNo: string;
    lotNo: string;
    grade: string;
    timestamp: bigint;
    companyName: string;
}
export enum UserRole {
    admin = "admin",
    user = "user",
    guest = "guest"
}
export interface backendInterface {
    addScan(id: bigint, timestamp: bigint, rdValue: number, plusBValue: number, grade: string, note: string, companyName: string, lotNo: string, prNo: string, userId: bigint): Promise<void>;
    assignCallerUserRole(user: Principal, role: UserRole): Promise<void>;
    clearAllScans(requestingUserId: bigint): Promise<void>;
    createUser(name: string, pin: string, isAdmin: boolean, requestingUserId: bigint): Promise<bigint>;
    deleteScan(id: bigint, requestingUserId: bigint): Promise<void>;
    deleteUser(userId: bigint, requestingUserId: bigint): Promise<void>;
    getAllScans(): Promise<Array<CottonScan>>;
    getCallerUserProfile(): Promise<UserProfile | null>;
    getCallerUserRole(): Promise<UserRole>;
    getScansByUser(userId: bigint): Promise<Array<CottonScan>>;
    getUserById(userId: bigint): Promise<AppUser | null>;
    getUserProfile(user: Principal): Promise<UserProfile | null>;
    isCallerAdmin(): Promise<boolean>;
    listUsers(): Promise<Array<AppUser>>;
    saveCallerUserProfile(profile: UserProfile): Promise<void>;
    updateUserPin(userId: bigint, newPin: string, requestingUserId: bigint): Promise<void>;
    validatePin(userId: bigint, pin: string): Promise<boolean>;
}
