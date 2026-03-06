import Map "mo:core/Map";

module {
  type OldActor = {
    scans : Map.Map<Nat, {
      id : Nat;
      timestamp : Int;
      rdValue : Float;
      plusBValue : Float;
      grade : Text;
      note : Text;
      companyName : Text;
      lotNo : Text;
      prNo : Text;
    }>;
  };

  type NewActor = {
    scans : Map.Map<Nat, {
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
    }>;
  };

  public func run(old : OldActor) : NewActor {
    let newScans = old.scans.map<Nat, {
      id : Nat;
      timestamp : Int;
      rdValue : Float;
      plusBValue : Float;
      grade : Text;
      note : Text;
      companyName : Text;
      lotNo : Text;
      prNo : Text;
    }, {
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
    }>(
      func(_id, oldScan) {
        { oldScan with userId = 0 };
      }
    );

    { scans = newScans };
  };
};
