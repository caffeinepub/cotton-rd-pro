module {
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

  public func run(state : {}) : {} {
    state;
  };
};
