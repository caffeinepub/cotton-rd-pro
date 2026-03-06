import Map "mo:core/Map";
import Array "mo:core/Array";
import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Order "mo:core/Order";
import Runtime "mo:core/Runtime";
import Float "mo:core/Float";

actor {
  type CottonScan = {
    id : Nat;
    timestamp : Int;
    rdValue : Float;
    plusBValue : Float;
    grade : Text;
    note : Text;
  };

  module CottonScan {
    public func compare(scan1 : CottonScan, scan2 : CottonScan) : Order.Order {
      Int.compare(scan2.timestamp, scan1.timestamp);
    };
  };

  let scans = Map.empty<Nat, CottonScan>();

  public shared ({ caller }) func addScan(id : Nat, timestamp : Int, rdValue : Float, plusBValue : Float, grade : Text, note : Text) : async () {
    if (scans.containsKey(id)) { Runtime.trap("Scan with this ID already exists") };
    let scan : CottonScan = {
      id;
      timestamp;
      rdValue;
      plusBValue;
      grade;
      note;
    };
    scans.add(id, scan);
  };

  public shared ({ caller }) func deleteScan(id : Nat) : async () {
    if (not scans.containsKey(id)) { Runtime.trap("Scan with this ID does not exist") };
    scans.remove(id);
  };

  public query ({ caller }) func getAllScans() : async [CottonScan] {
    scans.values().toArray().sort();
  };

  public shared ({ caller }) func clearAllScans() : async () {
    scans.clear();
  };
};
