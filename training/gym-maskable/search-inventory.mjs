// What a later lookahead would have to respect. This module does not search
// and it does not choose an action.
export const SEARCH_INVENTORY = {
  connected: false,
  takesOfficialDecisions: false,
  stateCopy: {
    tool: "structuredClone, the same clone dispatchUniversalAction already takes before it resolves",
    note: "dispatchUniversalAction clones its input before resolving, then returns the clone. legalUniversalActions runs on the object you pass. ai-v3 stores legality notes on a WeakMap keyed by the state object. A branch must not share the live state with that cache. structuredClone does not copy WeakMap entries."
  },
  rngIsolation: {
    engine: "The match stores an xorshift seed on state.rng. random() writes the next seed back onto that object.",
    session: "GymSession.rng is a separate mulberry32 stream for the random research policy. It is not the match seed.",
    officialV2: "chooseWhiteSwordAction builds its own stream from seed, step, and seat. A reference call must not advance the live match.",
    rule: "A search rollout has to clone before any shuffle or reveal, and it must not read or write the session policy stream."
  },
  pending: {
    actor: "The decision actor is pending.player when a pending exists, otherwise the active player. Block, life, and trigger windows are often the other seat.",
    oneDispatch: "One dispatch can open another pending, including a leave replacement. A ply is not one dispatch.",
    order: "Order windows, top windows, and life-index sets are ordered payloads. A search must not keep only the first entry or skip the window."
  },
  hiddenInformation: {
    rule: "Do not fill the opponent hand, hidden life, or deck order. Hard search's hypothetical filler is a belief, and this interface does not call it."
  },
  moduleGlobal: {
    hazard: "dispatchUniversalAction assigns the module-level aotMatch to the clone it is resolving. A search that calls dispatch can change that global. This round does not call it."
  },
  cost: {
    measured: false,
    reason: "No lookahead was run. Do not reuse the flat MLP's steps per second as a search cost."
  },
  outputsAreNotWinRates: [
    "candidate logits",
    "softmax of those logits",
    "official v2 blend or Hard search scores",
    "the round-6 value head, which is still at initialization"
  ]
};
