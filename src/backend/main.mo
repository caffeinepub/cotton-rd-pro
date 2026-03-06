import Map "mo:core/Map";
import Array "mo:core/Array";
import Runtime "mo:core/Runtime";
import Int "mo:core/Int";
import Order "mo:core/Order";
import Time "mo:core/Time";
import Principal "mo:core/Principal";
import Nat "mo:core/Nat";
import Float "mo:core/Float";
import MixinAuthorization "authorization/MixinAuthorization";
import AccessControl "authorization/access-control";
import Migration "migration";

// Apply migration on upgrade
(with migration = Migration.run)
actor {
  type AppUser = {
    id : Nat;
    name : Text;
    pin : Text;
    isAdmin : Bool;
    createdAt : Int;
  };

  type CottonScan = {
    id : Nat;
    timestamp : Int;
    rdValue : Float;
    plusBValue : Float;
    grade : Text;
    note : Text;
    companyName : Text;
    lotNo : Text;
    prNo : Text;
    userId : Nat;
  };

  public type UserProfile = {
    name : Text;
    userId : Nat;
  };

  module CottonScan {
    public func compare(scan1 : CottonScan, scan2 : CottonScan) : Order.Order {
      Int.compare(scan2.timestamp, scan1.timestamp);
    };
  };

  let accessControlState = AccessControl.initState();
  include MixinAuthorization(accessControlState);

  let users = Map.empty<Nat, AppUser>();
  let scans = Map.empty<Nat, CottonScan>();
  let userProfiles = Map.empty<Principal, UserProfile>();

  // Seed admin user at actor initialization (fresh deploy)
  do {
    let admin : AppUser = {
      id = 1;
      name = "Admin";
      pin = "0000";
      isAdmin = true;
      createdAt = Time.now();
    };
    users.add(1, admin);
  };

  // Re-seed admin after upgrade if users map is empty
  system func postupgrade() {
    if (users.isEmpty()) {
      let admin : AppUser = {
        id = 1;
        name = "Admin";
        pin = "0000";
        isAdmin = true;
        createdAt = Time.now();
      };
      users.add(1, admin);
    };
  };

  // --------------------
  // Internal Helper for App-Level Admin Check
  // --------------------
  func requireAppAdmin(requestingUserId : Nat) {
    switch (users.get(requestingUserId)) {
      case (null) {
        Runtime.trap("Unauthorized: No user for this ID found. You are not an app-level admin.");
      };
      case (?user) {
        if (not user.isAdmin) {
          Runtime.trap("Unauthorized: You are not an app-level admin.");
        };
      };
    };
  };

  // --------------------
  // Internal Helper to Check if User is Admin
  // --------------------
  func isAppAdmin(userId : Nat) : Bool {
    switch (users.get(userId)) {
      case (null) { false };
      case (?user) { user.isAdmin };
    };
  };

  // --------------------
  // User Profile Management
  // --------------------
  public query ({ caller }) func getCallerUserProfile() : async ?UserProfile {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can access profiles");
    };
    userProfiles.get(caller);
  };

  public query ({ caller }) func getUserProfile(user : Principal) : async ?UserProfile {
    if (caller != user and not AccessControl.isAdmin(accessControlState, caller)) {
      Runtime.trap("Unauthorized: Can only view your own profile");
    };
    userProfiles.get(user);
  };

  public shared ({ caller }) func saveCallerUserProfile(profile : UserProfile) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can save profiles");
    };
    userProfiles.add(caller, profile);
  };

  // --------------------
  // User Management
  // --------------------
  // PUBLIC - no auth required (login screen needs to show user list before any user is logged in)
  public query func listUsers() : async [AppUser] {
    users.values().toArray();
  };

  // PUBLIC - no auth required (AuthContext needs to re-validate session)
  public query func getUserById(userId : Nat) : async ?AppUser {
    users.get(userId);
  };

  // USER MANAGEMENT (app-level admin auth with requestingUserId)
  public shared ({ caller }) func createUser(name : Text, pin : Text, isAdmin : Bool, requestingUserId : Nat) : async Nat {
    requireAppAdmin(requestingUserId);

    let nextId = getNextUserId();
    let user : AppUser = {
      id = nextId;
      name;
      pin;
      isAdmin;
      createdAt = Time.now();
    };
    users.add(nextId, user);
    nextId;
  };

  // Helper util to get next unused AppUserId by scanning for the lowest unused ID >= 2
  func getNextUserId() : Nat {
    var id = 2;
    while (users.containsKey(id)) {
      id += 1;
    };
    id;
  };

  public shared ({ caller }) func updateUserPin(userId : Nat, newPin : Text, requestingUserId : Nat) : async () {
    requireAppAdmin(requestingUserId);

    switch (users.get(userId)) {
      case (null) { Runtime.trap("We cannot update your PIN. No user with this ID found.") };
      case (?user) {
        let updatedUser = { user with pin = newPin };
        users.add(userId, updatedUser);
      };
    };
  };

  public shared ({ caller }) func deleteUser(userId : Nat, requestingUserId : Nat) : async () {
    requireAppAdmin(requestingUserId);
    if (not users.containsKey(userId)) { Runtime.trap("This user with the ID you want to delete does not exist.") };
    users.remove(userId);
  };

  // --------------------
  // Authentication
  // --------------------
  // PUBLIC - no auth required (used for login)
  public query func validatePin(userId : Nat, pin : Text) : async Bool {
    switch (users.get(userId)) {
      case (null) { false };
      case (?user) { user.pin == pin };
    };
  };

  // --------------------
  // Scan Management
  // --------------------
  public shared ({ caller }) func addScan(
    id : Nat,
    timestamp : Int,
    rdValue : Float,
    plusBValue : Float,
    grade : Text,
    note : Text,
    companyName : Text,
    lotNo : Text,
    prNo : Text,
    userId : Nat,
  ) : async () {
    if (scans.containsKey(id)) { Runtime.trap("Scan with this ID already exists") };
    let scan : CottonScan = {
      id;
      timestamp;
      rdValue;
      plusBValue;
      grade;
      note;
      companyName;
      lotNo;
      prNo;
      userId;
    };
    scans.add(id, scan);
  };

  public shared ({ caller }) func deleteScan(id : Nat, requestingUserId : Nat) : async () {
    switch (scans.get(id)) {
      case (null) { Runtime.trap("This scan cannot be deleted, because it does not exist.") };
      case (?scan) {
        // Allow deletion if requesting user is the scan owner OR an admin
        if (scan.userId != requestingUserId and not isAppAdmin(requestingUserId)) {
          Runtime.trap("Unauthorized: You can only delete your own scans unless you are an admin.");
        };
        scans.remove(id);
      };
    };
  };

  public query func getAllScans() : async [CottonScan] {
    scans.values().toArray().sort();
  };

  public query func getScansByUser(userId : Nat) : async [CottonScan] {
    let filtered : [CottonScan] = scans.values().toArray().filter(func(scan) { scan.userId == userId });
    filtered.sort();
  };

  public shared ({ caller }) func clearAllScans(requestingUserId : Nat) : async () {
    requireAppAdmin(requestingUserId);
    scans.clear();
  };
};
