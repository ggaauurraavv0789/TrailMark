// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Every distance, speed and time limit in one place. All are starting guesses tuned on pretend GPS.
// Change them after real walks, and write down why in ARCHITECTURE.md.
export const LIMITS = {
  // Cleaning live GPS (Track)
  maxAcc: 30,            // m: ignore readings less accurate than this
  maxSpeed: 15,          // m/s: faster than this between readings is a jump, not movement
  jumpSlack: 10,         // m: extra room before a move counts as a jump
  jumpTrust: 4,          // readings in a row at the new place before a jump is believed
  minStep: 2,            // m: smallest move added to the path
  simplifyTol: 2.5,      // m: points that change the shape less than this are removed

  // Turns (Line)
  turnMinAngle: 40,      // degrees: smaller bends are not called turns
  turnLook: 8,           // m: compare direction this far before and after a corner
  turnMerge: 10,         // m: two bends closer than this are one turn
  turnEdge: 6,           // m: no turns this close to the start or end

  // Following (Guide)
  offPathMin: 22,        // m: off-path limit with good GPS (see ARCHITECTURE.md for the campus tests)
  offPathMax: 30,        // m: off-path limit with weak GPS
  offPathAccScale: 1.5,  // off-path limit = accuracy x this, kept between the two above
  lostCount: 5,          // readings in a row off the path before "You have left the path"
  rejoinCount: 3,        // readings in a row near another part of the path before moving there
  searchBack: 15,        // m: look this far behind the last place on the path
  searchAhead: 45,       // m: and this far ahead
  awayCount: 3,          // readings in a row off the path and still moving away: lost sooner than lostCount
  wrongWay: 15,          // m: this far back along the path is the wrong way
  wrongCount: 3,         // or this many readings in a row walking against the path...
  wrongMin: 5,           // m: ...once at least this far back, so GPS jitter does not count
  wrongAngle: 120,       // degrees: walking this far from the path's direction is against it
  wrongWayClear: 5,      // m: forward again this far ends the warning
  missedPast: 8,         // m: this far straight on past a turn is a missed turn (about 12 m really walked: the position trails behind)
  missedCount: 2,        // readings in a row
  missedRough: 12,       // m: the same distance, when the phone gives no direction of its own
  missedWithin: 35,      // degrees: how close to the old direction counts as still going straight on
  missedOff: 8,          // m: and at least this far from every part of the path
  cornerRoom: 8,         // m: most extra room at a corner, for someone keeping to the outside of it
  cornerGrow: 3,         // m: but not for someone who got this much further out just before it
  sideRoom: 12,          // m: extra off-path room in weak GPS for someone walking along the path, not away from it
  sideAcc: 8,            // m: accuracy from which GPS counts as weak for this
  sideAngle: 25,         // degrees: closer to the path's direction than this is walking along it
  sideGrow: 6,           // m: getting this much further away in sideSecs is leaving the path
  sideSecs: 8,           // s
  gateAway: 8,           // m: after a ride, this much further from the gate than their closest means the walk has begun
  arriveLeft: 12,        // m: path left before arriving
  arriveMin: 22,         // m: distance to the tower point that counts as arrived, good GPS
  arriveMax: 30,         // m: same, weak GPS

  // Walking direction (Motion)
  moveSpeed: 0.8,        // m/s: faster than this is walking, so the walking direction is used
  stillSpeed: 0.5,       // m/s: slower than this is standing, so the compass is used
  stepSecs: 8,           // s: fewer steps than stepsWalking in this time is standing still, whatever GPS says
  stepsWalking: 4,       // a walker takes about 14 in 8 seconds; one shuffled foot is not walking
  rideSpeed: 2.2,        // m/s: faster than this is riding, which takes no steps
  realMove: 10,          // m: without a step sensor, warnings need a real move of at least this
  realSecs: 12,          // s: measured over this time
  stopSecs: 6,           // s: after standing this long, a new real move is needed
  courseStep: 5,         // m: when GPS gives no direction, work it out over at least this distance
  courseMix: 0.5,        // share of each new direction, to smooth it

  // The person on the map (Gait)
  runSpeed: 2.5,         // m/s: faster than this for a few seconds is running
  walkAgain: 2,          // m/s: slower than this is walking again; the gap between the two stops flicker
  gaitSecs: 6,           // s: the middle speed of this long decides
  gaitHold: 3,           // s: running or walking again must last this long before it is shown
  gaitStep: 1,           // s: the same for stopping, and for starting to walk

  // Walking route back to the path (FootRoute)
  routeEvery: 20,        // s: at most one request this often, for the whole app
  routeWait: 6,          // s: give up on an answer after this
  routeStray: 25,        // m: this far from the drawn route, a new one is needed
  routeMax: 3,           // a route longer than this many times the straight line (+150 m) is not used

  // Riding to the gate (Ride). No steps here: only GPS speed and movement
  rideOffer: 150,        // m: further than this from the gate, riding there is offered
  rideOff: 40,           // m: this far from the road route...
  rideOffCount: 3,       // ...for this many readings in a row while moving: ask for a new route
  rideBack: 60,          // m: look this far back on the route; riding back most of it also needs a new route
  rideAhead: 200,        // m: and this far ahead, for gaps in GPS at road speed
  ridePassed: 3,         // m: a turn this far behind is done, so the next one is shown
  rideBehind: 30,        // m: at the start of a route, riding the other way means turn around
  rideSoon: 200,         // m: speak a turn this early...
  rideNow: 40,           // m: ...and again this close
  rideArrive: 30,        // m: this close to the start of the trail is the gate
  rideArriveCount: 2,    // readings in a row
  rideEnd: 15,           // m: road left before the route has ended
  rideEndStray: 80,      // m: going this much further from the gate than where the road ended needs a new route

  // Stop photos while following
  stopPopup: 20,         // m: this close to a stop, its photo opens by itself
  stopGone: 40,          // m: past it by this much, the photo closes by itself

  // GPS test (spread)
  spreadGood: 8,         // m: 90% of points within this = good
  spreadUsable: 15,      // m: within this = usable, above = poor
  readyAcc: 12,          // m: start a walk or recording only at this accuracy or better
  draftEvery: 10,        // s: an unfinished recording is saved this often
  resumeNear: 20,        // m: a recording goes on only once the rider is this close to where it stopped
  minWalk: 20,           // m: a test walk shorter than this is not counted
  minWalkPoints: 5,      // good readings needed in a test walk

  // Real walk checks (realWalk)
  minFixes: 10,          // good readings needed
  maxGap: 25,            // s: longest time with no reading
  maxAvgSpeed: 12,       // m/s: faster on average is not a rider on a path
  maxJumps: 2,           // impossible jumps allowed
  walkSpeed: 2.2,        // m/s: slower than this counts as walking, so steps are checked
  stepsFrom: 25,         // m: check steps only on walks longer than this
  minSteps: 8,           // steps needed
  maxStride: 2,          // m per step: longer means fake movement

  // Second person (confirms)
  confirmTol: 20,        // m: a trail point is covered if the walk passes this close
  confirmCover: 0.8,     // share of the trail that must be covered
  confirmStart: 30,      // m: must start this close to the gate
  confirmEnd: 25,        // m: must end this close to the tower
  confirmEvery: 4,       // m: spacing of trail points checked
  turnStretch: 15,       // m: walked this far in the path's direction before and after each turn
  turnWithin: 30,        // degrees: how close the walking direction must be to the path's
  turnNear: 40,          // m: that stretch must be this close to the turn
  turnLeg: 20,           // m: direction is not checked on parts of the path shorter than this

  // Near-copies of a path already shared earn no points
  sameEnds: 25,          // m: gates and towers this close count as the same
  sameTol: 15,           // m: a point is on the other path if this close
  sameCover: 0.8,        // share of each path that must lie on the other

  // Gate code
  gateCodeEarly: 60,     // s: the code may be typed this long before the recording starts
  clockSkew: 60,         // s: phone clocks may be this far ahead of the server

  // Reports of closed paths and hazards
  reportNear: 25,        // m: a confirming rider must be this close to the report
  reportOnPath: 40,      // m: a reporter must be this close to the trail's path (anywhere along it)
  nearFixes: 3,          // GPS readings that must all be near the place
  nearAcc: 20,           // m: readings less accurate than this are not used
  nearFresh: 120,        // s: readings older than this are too old to answer a report
  reportFresh: 900,      // s: a report may be sent up to this long after the last reading on the path
  nearKeep: 20,          // readings sent with a report or answer
  closedHours: 24,       // a closed path report expires after this, unless confirmed again
  hazardHours: 72,       // a hazard report expires after this

  // Rerouting over saved trails
  routeStep: 5,          // m: spacing of points along each trail
  joinGap: 8,            // m: two trails are joined only where their recorded paths come this close
  blockRadius: 12,       // m: path within this of a closed report cannot be used

  // Recording
  stopNear: 8,           // m: two stops closer than this along the path are merged in the list
};
