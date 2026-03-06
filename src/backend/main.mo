import Map "mo:core/Map";
import Array "mo:core/Array";
import Runtime "mo:core/Runtime";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Order "mo:core/Order";
import Float "mo:core/Float";
import Time "mo:core/Time";
import Principal "mo:core/Principal";
import Migration "migration";
import MixinAuthorization "authorization/MixinAuthorization";
import AccessControl "authorization/access-control";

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

  // Initialize with default admin user
  system func preupgrade() {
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
  // User Management (Admin Only)
  // --------------------

  public query ({ caller }) func listUsers() : async [AppUser] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can list users");
    };
    users.values().toArray();
  };

  public query ({ caller }) func getUserById(userId : Nat) : async ?AppUser {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can fetch users");
    };
    users.get(userId);
  };

  public shared ({ caller }) func createUser(name : Text, pin : Text, isAdmin : Bool) : async Nat {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can create users");
    };
    let newId = users.toArray().size() + 1;
    let user : AppUser = {
      id = newId;
      name;
      pin;
      isAdmin;
      createdAt = Time.now();
    };
    users.add(newId, user);
    newId;
  };

  public shared ({ caller }) func updateUserPin(userId : Nat, newPin : Text) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can update PINs");
    };
    switch (users.get(userId)) {
      case (null) { Runtime.trap("No user with this ID found") };
      case (?user) {
        let updatedUser = { user with pin = newPin };
        users.add(userId, updatedUser);
      };
    };
  };

  public shared ({ caller }) func deleteUser(userId : Nat) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can delete users");
    };
    if (not users.containsKey(userId)) { Runtime.trap("No user with this ID found") };
    users.remove(userId);
  };

  // --------------------
  // Authentication
  // --------------------
  public query ({ caller }) func validatePin(userId : Nat, pin : Text) : async Bool {
    // No authorization check - this is used for authentication itself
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
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can add scans");
    };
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

  public shared ({ caller }) func deleteScan(id : Nat) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can delete scans");
    };
    if (not scans.containsKey(id)) { Runtime.trap("Scan with this ID does not exist") };

    // Additional check: only allow deletion if admin or scan owner
    switch (scans.get(id)) {
      case (null) { Runtime.trap("Scan with this ID does not exist") };
      case (?scan) {
        // For now, allow any authenticated user to delete
        // In a production system, you might want to check scan ownership
        scans.remove(id);
      };
    };
  };

  public query ({ caller }) func getAllScans() : async [CottonScan] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can view scans");
    };
    scans.values().toArray().sort();
  };

  public query ({ caller }) func getScansByUser(userId : Nat) : async [CottonScan] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can view scans");
    };
    let filtered : [CottonScan] = scans.values().toArray().filter(func(scan) { scan.userId == userId });
    filtered.sort();
  };

  public shared ({ caller }) func clearAllScans() : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can clear all scans");
    };
    scans.clear();
  };
};
